# Practice STT PoC

The local CLI compares three transcripts of one utterance. Practice's existing Web Speech API runs live on its own microphone path. Both Gemini lanes receive the same WAV bytes exported from Practice's RNNoise recording, under `gemini-3.5-flash-lite`. Only the contextual lane receives the public question text, topic and vocabulary hints. The browser and human transcripts stay local to the runner. The tool has no HTTP route and does not initialize the application or database.

## Capture one clip

1. Open an existing question in the local Practice Workspace with a legitimate session. In Chromium DevTools, set a breakpoint on `capture.audio = audio` in `apps/web/src/hooks/use-audio-recorder.ts`. Start a new voice response with an empty transcript. Confirm `audio.mode === 'rnnoise'` and `audio.stream !== audio.input`, then remove the breakpoint and resume **before speaking**. If the browser fell back to another mode, omit that clip from the RNNoise comparison.
2. Select Vietnamese (`vi-VN`) and read one short mixed-language sample. Use normal Vietnamese and your usual pronunciation of the English terms. Stop recording and wait for the browser transcript to finish. Copy the unedited `document.getElementById('practice-transcript')?.value`. An empty string records an observed empty result. Omit the manifest field only if Web Speech did not run or you could not capture its output. Leave the Practice answer unsubmitted.
3. With playback available on the same question, run the following in DevTools. It converts the browser's recorded Blob locally to mono PCM16 WAV at 16 kHz. It prints the recorder MIME and export MIME, and downloads the WAV. It uses the rendered audio player, so it cannot verify the RNNoise mode by itself.

```js
await (async () => {
    const playback = document.querySelectorAll('audio[src^="blob:"]');
    if (playback.length !== 1)
        throw new Error('Open exactly one Practice recording.');
    const player = playback[0];
    const blob = await fetch(player.currentSrc || player.src).then(
        (response) => {
            if (!response.ok) throw new Error('Recording is unavailable.');
            return response.blob();
        },
    );
    const decoded = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(
        await blob.arrayBuffer(),
    );
    const samples = decoded.getChannelData(0);
    const wav = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(wav);
    const ascii = (offset, text) => {
        for (const [index, character] of [...text].entries()) {
            view.setUint8(offset + index, character.charCodeAt(0));
        }
    };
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
        const value = Math.max(-1, Math.min(1, samples[index]));
        view.setInt16(
            44 + index * 2,
            Math.round(value * (value < 0 ? 32768 : 32767)),
            true,
        );
    }
    const link = document.createElement('a');
    link.download = 'practice-sample.wav';
    link.href = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    console.info({
        recorderMime: blob.type,
        exportMime: 'audio/wav',
        seconds: decoded.duration,
    });
})();
```

Use the same clip in both Gemini lanes. Record a few clips across quiet and mild background noise, including a factual mistake, negation and number. These examples are for separate clips.

- “Trong Angular, em dùng Signal và Computed Signal. Em không dùng effect để tính giá trị đó. Theo em, Angular không có Dependency Injection. Em dùng RxJS ở hai chỗ.”
- “Trong React, em dùng useEffect để đăng ký sự kiện. Em không dùng Angular ở đây. Theo em, useEffect luôn chạy đúng một lần.”

The incorrect claims are deliberate. Listen to the actual export and write the verbatim human transcript independently before reading provider outputs. For latency, optionally record the browser's stop-to-`SpeechRecognition.onend` interval as `webSpeechFinalizationMs`. Measure from the same stop action using `performance.now()` on both sides. Browser processing overlaps with the recording. This interval and Gemini's post-recording request time both represent extra wait, with different work included.

## Run locally

Save a UTF-8 `sample.json` next to the exported WAV, preferably outside the repo. Replace the example question, vocabulary and transcript placeholders with observations for the clip. Include plausible terms you did not say in `vocabulary` to test whether the model inserts hints. Omit `humanTranscript` until the actual clip has been transcribed by a person. Supply only public question text and vocabulary in `context`.

```json
{
    "audioFile": "practice-sample.wav",
    "mimeType": "audio/wav",
    "context": {
        "question": "Angular quản lý trạng thái và phụ thuộc như thế nào?",
        "topic": "Angular",
        "vocabulary": [
            "Angular",
            "Signal",
            "Computed Signal",
            "effect",
            "RxJS",
            "Dependency Injection",
            "NgRx"
        ]
    },
    "webSpeechTranscript": "REPLACE with the unedited browser output",
    "humanTranscript": "REPLACE with the verbatim transcript of the exported audio"
}
```

Run these commands from the repository root in PowerShell.

```powershell
pnpm.cmd --dir apps/api build
$env:NODE_ENV = 'development'
$samplePath = 'C:/path/to/sample.json'
node apps/api/dist/scripts/run-practice-stt-poc.js $samplePath
node --env-file=apps/api/.env apps/api/dist/scripts/run-practice-stt-poc.js --run $samplePath
```

The first invocation validates the WAV/manifest and can score an available Web Speech transcript without credentials. `--run` sends two requests with the existing server-side `GEMINI_API_KEY`. Run on consented benchmark clips without personal details. `--context-first` reverses lane order for alternate clips to reduce first-request bias. The CLI reports failures and stops the pair if a request fails. It has no model fallback or automatic retry.

## Score and interpret

- **Transcript accuracy.** Word error rate is edit distance divided by the number of reference tokens, after NFC normalization and ignoring case/punctuation. Vietnamese space-separated tokens are often syllables. `[không rõ]` is counted separately and the omitted words still count as errors. One should listen to the marked spans to judge whether the model abstained appropriately.
- **Technical terminology.** The report compares expected and observed occurrences, checking longer phrases first so `Computed Signal` does not also count as `Signal`. Extra occurrences flag possible vocabulary insertion. This is a lexical count and does not guarantee terms were used in the correct sentence.
- **Meaning and hallucinations.** For every lane, listen to the clip alongside the transcript. Record each added claim, changed negation/number, factual correction and guessed unclear span with a timestamp. Track these separately from harmless punctuation and spelling. Mark a lane `NOT VERIFIED` until this review is done. WER and extra counts cannot establish semantic safety.
- **Latency, tokens and cost.** The CLI logs wall-clock request time and SDK usage metadata per Gemini lane, including thinking tokens when returned. The estimate uses standard posted input and output rates. Project eligibility, quota and billing are checked in Google AI Studio. Google lists a free tier and notes free-tier inputs can be used to improve its products. For scale, 60 seconds at the documented 32 audio tokens/s, with 250 additional input tokens and 250 output tokens including thinking, costs about $0.00128 per paid request or $0.00255 for the two lanes under those assumptions.

[Gemini audio MIME and token documentation](https://aistudio.google.com/docs/audio#supported-formats) · [Gemini 3.5 Flash-Lite capabilities](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite) · [Standard rates and free-tier terms](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite)

## Gemini Audio playground

Build the API package, set `NODE_ENV=development` and run `node apps/api/tools/practice-stt/playground-server.mjs` from the workspace root. Open `http://127.0.0.1:4317`. Recording, playback, WAV export and optional Web Speech are available locally. For Gemini requests, start the same command with `--gemini-free-tier` and load an existing verified free-tier Gemini key through the environment. The launcher cannot verify billing.

## Historical Whisper benchmarks

Whisper was removed from Interviewly. These observations are retained for reference. In a separate 18.7-second natural Vietnamese/English test, browser Base WebGPU produced repeated unrelated text and 158.6% WER, compared with 55.2% for Web Speech. Results from the short FLEURS sample below did not establish real-world suitability.

### Browser and Faster-Whisper results

The same 10.2-second Vietnamese FLEURS clip was used on Windows for the browser and the saved Faster-Whisper comparisons. The browser ran in installed Chrome with an RTX 2060 adapter. Times below are decoding times. RTF is decoding time divided by audio length. [FLEURS dataset](https://huggingface.co/datasets/google/fleurs)

| Lane                           | No context, time / RTF / WER | With context, time / RTF / WER |
| ------------------------------ | ---------------------------- | ------------------------------ |
| Browser Base q8, WebGPU        | 13.19 s / 1.29 / 25.6%       | 12.59 s / 1.23 / 33.3%         |
| Browser Base q8, WASM          | 9.15 s / 0.90 / 20.5%        | 9.33 s / 0.91 / 25.6%          |
| Faster-Whisper Small, CPU INT8 | 4.64 s / 0.45 / 15.4%        | 6.87 s / 0.67 / 15.4%          |
| Faster-Whisper Turbo, CUDA     | 2.21 s / 0.22 / 2.6%         | 1.73 s / 0.17 / 2.6%           |
| Web Speech                     | NOT VERIFIED                 | —                              |

The browser fetched 79.7 MB on the first run, including the tokenizer and model configuration. Downloads took 4.70 s on WebGPU and 4.51 s on WASM. First initialization including downloads took 6.09 s and 5.46 s respectively. With external model requests blocked, fresh workers initialized from cache in 2.88 s on WebGPU and 2.53 s on WASM. The cold WebGPU run reached about 1,296 MiB summed Chrome-process RSS and 2,362 MiB device-wide VRAM from a 1,843 MiB baseline. The cold WASM run reached about 1,207 MiB summed Chrome-process RSS. Shared pages can inflate the RSS sum, and other desktop activity can affect the GPU measurement. The largest observed animation-frame gap during these runs was 12.2 ms in this headless Chrome setup.

Context increased WER on this clip. It contains no English technical terminology, so code-switching accuracy, preservation of technical claims and actual microphone quality remain NOT VERIFIED. Comparisons across different checkpoints and runtimes are descriptive.

### Small q8 follow-up

Small downloaded 251.9 MB including tokenizer/config in 8.19 s. The same 10.2 s clip gave 15.4% WER on WebGPU and WASM with prompting disabled. Cold WebGPU initialized in 9.79 s and decoded in 31.22 s (3.06× audio duration). Cached WebGPU initialized in 3.46 s and decoded in 29.94 s. Cached WASM initialized in 2.74 s and decoded in 21.61 s (2.12×). The cached runs added zero remote requests with model hosting blocked.

Cold WebGPU peaked at 4,669 MiB of summed Chrome-process RSS and 3,616 MiB device-wide VRAM from 1,642 MiB before the run. WASM peaked at 4,125 MiB RSS after the preceding GPU run, so the reported RSS includes retained browser memory. Device-wide VRAM stayed at its starting 3,052 MiB during that WASM run.
