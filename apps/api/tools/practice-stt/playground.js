import { openMicrophoneAudio } from '/microphone-audio.js';
import { parseBenchmarkWav } from '/benchmark-wav.js';
import { compareTranscript } from '/practice-stt-metrics.js';

const byId = (id) => document.getElementById(id);
const ui = Object.fromEntries(
    [
        'start',
        'stop',
        'download',
        'playback',
        'recording-state',
        'raw-mic',
        'mic-level',
        'signal',
        'signal-summary',
        'web-speech',
        'web-speech-state',
        'wav-file',
        'speech-opt-in',
        'question',
        'topic',
        'vocabulary',
        'gold',
        'context-first',
        'gemini',
        'gemini-note',
        'run-state',
        'results',
    ].map((id) => [id, byId(id)]),
);
const contextInputs = [ui.question, ui.topic, ui.vocabulary, ui.gold];
const reports = new Map();
const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
let active;
let clip;
let busy = false;
let geminiEnabled = false;

function refreshControls() {
    const locked = Boolean(active) || busy;
    ui.start.disabled = Boolean(active) || busy;
    ui.stop.disabled = !active?.recorder || active.stopping;
    ui['wav-file'].disabled = locked;
    ui['speech-opt-in'].disabled = locked;
    ui['raw-mic'].disabled = locked;
    ui['web-speech'].readOnly = clip?.mode !== 'file' || locked;
    ui.gemini.disabled = !geminiEnabled || !clip || locked;
    for (const input of contextInputs) input.disabled = busy;
}

function clearClip() {
    if (clip) URL.revokeObjectURL(clip.url);
    clip = undefined;
    ui.playback.removeAttribute('src');
    ui.playback.hidden = true;
    ui['mic-level'].hidden = true;
    ui['signal'].value = 0;
    ui['signal-summary'].textContent = '';
    ui.download.removeAttribute('href');
    ui.download.hidden = true;
    ui['web-speech'].value = '';
    reports.clear();
    ui.results.replaceChildren();
}

function beginWebSpeech(capture) {
    if (!Recognition) {
        capture.speechError = 'Trình duyệt không hỗ trợ Web Speech.';
        return;
    }
    try {
        const recognition = new Recognition();
        recognition.lang = 'vi-VN';
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.onresult = (event) => {
            const results = Array.from(event.results);
            capture.finalText = results
                .filter((result) => result.isFinal)
                .map((result) => result[0].transcript)
                .join(' ')
                .trim();
            ui['web-speech'].value = results
                .map((result) => result[0].transcript)
                .join(' ')
                .trim();
        };
        recognition.onerror = (event) => {
            if (event.error !== 'no-speech')
                capture.speechError = `Web Speech: ${event.error}`;
        };
        capture.speechDone = new Promise((resolve) => {
            recognition.onend = () => {
                capture.speechEnded = true;
                if (capture.stoppedAt != null)
                    capture.speechMs = Math.round(
                        performance.now() - capture.stoppedAt,
                    );
                resolve();
            };
        });
        recognition.start();
        capture.recognition = recognition;
    } catch {
        capture.speechError = 'Web Speech không khởi động được.';
    }
}

async function beginCapture() {
    if (active || busy) return;
    clearClip();
    ui['run-state'].textContent = '';
    const capture = {
        controller: new AbortController(),
        chunks: [],
        finalText: '',
        raw: ui['raw-mic'].checked,
        useWebSpeech: ui['speech-opt-in'].checked,
    };
    active = capture;
    ui['recording-state'].textContent = 'Đang xin quyền microphone…';
    refreshControls();
    try {
        if (capture.raw) {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: false,
                    noiseSuppression: false,
                    autoGainControl: false,
                },
            });
            const stopTracks = () =>
                stream.getTracks().forEach((track) => track.stop());
            const signal = capture.controller.signal;
            if (signal.aborted) stopTracks();
            signal.throwIfAborted();
            signal.addEventListener('abort', stopTracks, { once: true });
            capture.audio = { input: stream, stream, mode: 'direct' };
        } else {
            capture.audio = await openMicrophoneAudio(
                capture.controller.signal,
                () => {
                    capture.processorFailed = true;
                    void stopCapture();
                },
            );
        }
        capture.recorder = new MediaRecorder(capture.audio.stream);
        capture.recordingDone = new Promise((resolve) => {
            capture.recorder.ondataavailable = ({ data }) => {
                if (data.size) capture.chunks.push(data);
            };
            capture.recorder.onstop = () => resolve(true);
            capture.recorder.onerror = () => resolve(false);
        });
        capture.recorder.start();
        if (capture.useWebSpeech) beginWebSpeech(capture);
        capture.timer = setTimeout(() => void stopCapture(), 60_000);
        ui['recording-state'].textContent =
            `Đang ghi · ${capture.raw ? 'mic trực tiếp' : capture.audio.mode} · ${capture.audio.input.getAudioTracks()[0]?.label || 'Mic mặc định'}.`;
        ui['web-speech-state'].textContent =
            capture.speechError ??
            (capture.useWebSpeech
                ? 'Web Speech đang nghe qua microphone của trình duyệt.'
                : 'Web Speech đang tắt.');
        refreshControls();
    } catch (error) {
        capture.controller.abort();
        active = undefined;
        ui['recording-state'].textContent =
            error.name === 'NotAllowedError'
                ? 'Hãy cấp quyền microphone rồi thử lại.'
                : 'Không thể mở microphone.';
        refreshControls();
    }
}

async function wavFromRecording(recording) {
    const context = new OfflineAudioContext(1, 1, 16000);
    const decoded = await context.decodeAudioData(
        await recording.arrayBuffer(),
    );
    const samples = decoded.getChannelData(0);
    const wav = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(wav);
    const ascii = (offset, text) =>
        [...text].forEach((character, index) =>
            view.setUint8(offset + index, character.charCodeAt(0)),
        );
    ascii(0, 'RIFF');
    view.setUint32(4, wav.byteLength - 8, true);
    ascii(8, 'WAVEfmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, 16000, true);
    view.setUint32(28, 32000, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    ascii(36, 'data');
    view.setUint32(40, samples.length * 2, true);
    for (let index = 0; index < samples.length; index++) {
        const sample = Math.max(-1, Math.min(1, samples[index]));
        view.setInt16(
            44 + index * 2,
            Math.round(sample * (sample < 0 ? 32768 : 32767)),
            true,
        );
    }
    return { wav, seconds: decoded.duration };
}

async function stopCapture() {
    const capture = active;
    if (!capture?.recorder || capture.stopping) return;
    capture.stopping = true;
    capture.stoppedAt = performance.now();
    clearTimeout(capture.timer);
    refreshControls();
    ui['recording-state'].textContent = 'Đang hoàn tất bản ghi…';
    try {
        if (capture.recognition && !capture.speechEnded) {
            try {
                capture.recognition.stop();
            } catch {
                capture.speechError =
                    'Web Speech không thể hoàn tất bản chép lời.';
            }
        }
        const waitSpeech = capture.speechDone
            ? Promise.race([
                  capture.speechDone,
                  new Promise((resolve) => setTimeout(resolve, 1600)),
              ])
            : Promise.resolve();
        if (!capture.raw) await capture.audio.flush();
        if (capture.recorder.state !== 'inactive') capture.recorder.stop();
        const [recorded] = await Promise.all([
            capture.recordingDone,
            waitSpeech,
        ]);
        if (!recorded || !capture.chunks.length || capture.processorFailed)
            throw new Error('Invalid recording');
        if (capture.recognition && !capture.speechEnded)
            capture.speechError = 'Web Speech chưa hoàn tất khi dừng ghi.';
        const recorderMime =
            capture.recorder.mimeType || capture.chunks[0].type;
        const { wav, seconds } = await wavFromRecording(
            new Blob(capture.chunks, { type: recorderMime }),
        );
        const speech =
            capture.recognition && !capture.speechError
                ? capture.finalText
                : undefined;
        await setClip(
            wav,
            seconds,
            capture.raw ? 'direct' : capture.audio.mode,
            speech,
            speech !== undefined ? capture.speechMs : undefined,
        );
        const track = capture.audio.input.getAudioTracks()[0];
        if (track?.label)
            ui['recording-state'].textContent += ` Mic: ${track.label}.`;
        ui['web-speech-state'].textContent =
            capture.speechError ??
            (!capture.useWebSpeech
                ? 'Web Speech đang tắt.'
                : speech
                  ? 'Đã giữ bản chép lời gốc.'
                  : 'Web Speech trả bản chép lời rỗng.');
    } catch {
        ui['recording-state'].textContent = capture.processorFailed
            ? 'RNNoise gặp lỗi. Hãy thu lại mẫu.'
            : 'Không thể hoàn tất bản ghi WAV.';
    } finally {
        if (capture.recognition && !capture.speechEnded)
            capture.recognition.abort();
        capture.controller.abort();
        active = undefined;
        refreshControls();
    }
}

async function setClip(wav, seconds, mode, speech, speechMs) {
    const { pcm } = parseBenchmarkWav(wav);
    let peak = 0;
    for (const amplitude of pcm) peak = Math.max(peak, Math.abs(amplitude));
    const hash = await crypto.subtle.digest('SHA-256', wav);
    const sha256 = [...new Uint8Array(hash)]
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
    const blob = new Blob([wav], { type: 'audio/wav' });
    clip = {
        blob,
        sha256,
        seconds,
        mode,
        url: URL.createObjectURL(blob),
        speech,
        speechMs,
    };
    ui.playback.src = clip.url;
    ui.download.href = clip.url;
    ui.playback.hidden = false;
    ui.download.hidden = false;
    ui['recording-state'].textContent =
        `${seconds.toFixed(1)} giây · ${mode === 'file' ? 'file đã mở' : mode === 'direct' ? 'mic trực tiếp' : mode} · WAV PCM16 16 kHz.`;
    ui['mic-level'].hidden = false;
    ui['signal'].value = Math.min(1, peak * 5);
    ui['signal-summary'].textContent =
        peak === 0
            ? 'Bản ghi im lặng hoàn toàn.'
            : `Đỉnh tín hiệu ${Math.round(20 * Math.log10(peak))} dBFS${peak < 0.01 ? ' · rất nhỏ' : ''}.`;
    ui['web-speech'].value = speech ?? '';
    renderReports();
}

async function openWav(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file || active || busy) return;
    busy = true;
    refreshControls();
    try {
        if (file.size > 44 + 65 * 32_000) throw new Error('File WAV quá dài.');
        const wav = await file.arrayBuffer();
        const { seconds } = parseBenchmarkWav(wav);
        clearClip();
        await setClip(wav, seconds, 'file');
        ui['web-speech-state'].textContent =
            'Có thể dán bản Web Speech gốc của đúng mẫu này.';
    } catch (error) {
        ui['recording-state'].textContent = error.message;
    } finally {
        busy = false;
        refreshControls();
    }
}

function toBase64(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
}

function showCard(label, transcript, metrics, details) {
    const card = document.createElement('article');
    card.className = 'result';
    const heading = document.createElement('h3');
    heading.textContent = label;
    const text = document.createElement('p');
    text.className = 'transcript';
    text.textContent =
        transcript === ''
            ? 'Bản chép lời rỗng'
            : (transcript ?? 'Chưa xác minh');
    const info = document.createElement('p');
    info.className = 'metrics';
    const percent = (value) =>
        typeof value === 'number' ? `${(value * 100).toFixed(1)}%` : '—';
    const statistics = [
        `WER ${percent(metrics?.wordErrorRate)}`,
        `Thuật ngữ ${percent(metrics?.terminologyRecall)}`,
    ];
    if (metrics?.termCounts?.length)
        statistics.push(
            metrics.termCounts
                .map(
                    (item) =>
                        `${item.term} ${item.matched}/${item.expected}${item.extra ? ` (+${item.extra})` : ''}`,
                )
                .join(', '),
        );
    info.textContent = [...details, ...statistics].filter(Boolean).join(' · ');
    card.append(heading, text, info);
    ui.results.append(card);
}

function renderReports() {
    ui.results.replaceChildren();
    const first = reports.values().next().value;
    if (!clip) return;
    const webSpeech = first?.webSpeech ?? {
        transcript: clip.speech,
        metrics: compareTranscript(clip.speech ?? null, sampleInput(false)),
        stopToFinalMs: clip.speechMs,
    };
    showCard('Web Speech', webSpeech.transcript, webSpeech.metrics, [
        webSpeech.stopToFinalMs != null &&
            `${webSpeech.stopToFinalMs} ms sau khi dừng`,
    ]);
    for (const report of reports.values()) {
        for (const lane of report.gemini) {
            showCard(
                `Gemini · ${lane.lane === 'context' ? 'Có ngữ cảnh' : 'Không ngữ cảnh'}`,
                lane.transcript,
                lane.metrics,
                [
                    lane.latencyMs != null && `${lane.latencyMs} ms`,
                    lane.usage?.totalTokenCount != null &&
                        `${lane.usage.totalTokenCount} token`,
                    lane.paidEstimateUsd != null &&
                        `USD ${lane.paidEstimateUsd.toFixed(5)} ước tính`,
                    lane.error,
                ],
            );
        }
    }
}

function sampleInput(requireContext = true) {
    const question = ui.question.value.trim();
    const topic = ui.topic.value.trim();
    const vocabulary = ui.vocabulary.value
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean);
    if (
        requireContext &&
        (!question ||
            !topic ||
            vocabulary.length > 30 ||
            vocabulary.some((item) => item.length > 80))
    ) {
        ui['run-state'].textContent =
            'Nhập câu hỏi, chủ đề và tối đa 30 thuật ngữ ngắn.';
        return null;
    }
    return {
        context: { question, topic, vocabulary },
        humanTranscript: ui.gold.value.trim() || undefined,
        webSpeechTranscript: clip.speech,
        webSpeechFinalizationMs: clip.speechMs,
    };
}

async function benchmark() {
    if (!clip || active || busy || !geminiEnabled) return;
    const sample = sampleInput();
    if (!sample) return;
    busy = true;
    refreshControls();
    ui['run-state'].textContent = 'Đang chạy hai lượt trên cùng bản ghi…';
    try {
        const response = await fetch('/benchmark', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                provider: 'gemini',
                contextFirst: ui['context-first'].checked,
                audio: await toBase64(clip.blob),
                audioSha256: clip.sha256,
                captureMode: clip.mode,
                sample,
            }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        if (result.audio.sha256 !== clip.sha256)
            throw new Error('Kết quả không khớp bản ghi.');
        reports.set('gemini', result);
        renderReports();
        ui['run-state'].textContent = result.comparisonComplete
            ? 'Đã có kết quả.'
            : 'Gemini chưa hoàn tất cả hai lượt.';
    } catch (error) {
        ui['run-state'].textContent =
            error.message || 'Không lấy được kết quả benchmark.';
    } finally {
        busy = false;
        refreshControls();
    }
}

ui.start.addEventListener('click', beginCapture);
ui.stop.addEventListener('click', stopCapture);
ui['wav-file'].addEventListener('change', openWav);
ui.gemini.addEventListener('click', benchmark);
ui['web-speech'].addEventListener('input', () => {
    if (clip?.mode === 'file') clip.speech = ui['web-speech'].value;
});
for (const input of [...contextInputs, ui['web-speech']])
    input.addEventListener('input', () => {
        const hadReport = reports.size > 0;
        reports.clear();
        renderReports();
        if (hadReport)
            ui['run-state'].textContent =
                'Đã đổi dữ liệu đối chiếu. Chạy lại benchmark cho bản ghi này.';
    });
window.addEventListener('pagehide', () => {
    clearTimeout(active?.timer);
    active?.recognition?.abort();
    active?.controller.abort();
    if (clip) URL.revokeObjectURL(clip.url);
});
try {
    const config = await fetch('/config.json').then((response) =>
        response.json(),
    );
    geminiEnabled = Boolean(config.gemini);
    if (geminiEnabled)
        ui['gemini-note'].textContent =
            'Chỉ nút Chạy Gemini gửi WAV tới Google. Dùng mẫu thu thử đã được đồng ý.';
} catch {
    ui['gemini-note'].textContent = 'Không đọc được cấu hình Gemini.';
}
refreshControls();
