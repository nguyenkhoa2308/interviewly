'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
    openMicrophoneAudio,
    type MicrophoneAudio,
} from '@/lib/microphone-audio';

type Capture = {
    controller: AbortController;
    audio?: MicrophoneAudio;
    recorder?: MediaRecorder;
    elapsed: number;
    beganAt?: number;
    pausing?: boolean;
    stopping?: boolean;
};

export type RecordedAudio = {
    blob: Blob;
    url: string;
    duration: number;
};

function stopClock(capture: Capture) {
    if (capture.beganAt === undefined) return;
    capture.elapsed += (performance.now() - capture.beganAt) / 1000;
    capture.beganAt = undefined;
}

export function useAudioRecorder() {
    const current = useRef<Capture | null>(null);
    const url = useRef<string | null>(null);
    const [recording, setRecording] = useState<RecordedAudio | null>(null);
    const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
    const [phase, setPhase] = useState<
        'idle' | 'opening' | 'recording' | 'paused' | 'stopping'
    >('idle');
    const [error, setError] = useState<string | null>(null);
    const supported =
        typeof window !== 'undefined' &&
        typeof window.MediaRecorder === 'function' &&
        typeof navigator.mediaDevices?.getUserMedia === 'function';

    const discardCapture = useCallback(() => {
        const capture = current.current;
        current.current = null;
        if (!capture) return;
        if (capture.recorder && capture.recorder.state !== 'inactive') {
            capture.recorder.stop();
        }
        capture.controller.abort();
    }, []);

    function deleteRecording() {
        if (url.current) URL.revokeObjectURL(url.current);
        url.current = null;
        setRecording(null);
    }

    useEffect(
        () => () => {
            discardCapture();
            if (url.current) URL.revokeObjectURL(url.current);
            url.current = null;
        },
        [discardCapture],
    );

    const stop = useCallback(() => {
        const capture = current.current;
        if (!capture || capture.stopping) return;
        const recorder = capture.recorder;
        if (!recorder) {
            discardCapture();
            setPhase('idle');
            return;
        }
        if (recorder.state === 'inactive') return;
        capture.stopping = true;
        stopClock(capture);
        setPhase('stopping');
        const finish = () => {
            if (current.current !== capture) return;
            if (recorder.state !== 'inactive') recorder.stop();
            capture.controller.abort();
            setAnalyser(null);
        };
        const drain = capture.audio?.flush();
        if (drain) void drain.then(finish);
        else finish();
    }, [discardCapture]);

    async function start() {
        if (!supported || current.current) return false;
        const capture: Capture = {
            elapsed: 0,
            controller: new AbortController(),
        };
        current.current = capture;
        setPhase('opening');
        setError(null);

        try {
            const audio = await openMicrophoneAudio(
                capture.controller.signal,
                () => {
                    if (current.current !== capture) return;
                    setError(
                        'Bộ lọc âm thanh bị gián đoạn. Bản ghi đã được dừng.',
                    );
                    stop();
                },
            );
            if (current.current !== capture) {
                audio.close();
                return false;
            }
            capture.audio = audio;
            const recorder = new MediaRecorder(audio.stream);
            const chunks: Blob[] = [];
            capture.recorder = recorder;
            recorder.ondataavailable = ({ data }) => {
                if (current.current === capture && data.size) chunks.push(data);
            };
            recorder.onstop = () => {
                if (current.current !== capture) return;
                stopClock(capture);
                discardCapture();
                setAnalyser(null);
                setPhase('idle');
                if (!chunks.length) {
                    setError('Chưa nhận được âm thanh để nghe lại.');
                    return;
                }
                if (url.current) URL.revokeObjectURL(url.current);
                const blob = new Blob(chunks, {
                    type: recorder.mimeType || chunks[0].type,
                });
                url.current = URL.createObjectURL(blob);
                setRecording({
                    blob,
                    url: url.current,
                    duration: capture.elapsed,
                });
            };
            recorder.onerror = () => {
                if (current.current !== capture) return;
                discardCapture();
                setAnalyser(null);
                setPhase('idle');
                setError(
                    'Ghi âm bị gián đoạn. Bạn có thể thử lại hoặc nhập văn bản.',
                );
            };
            for (const track of audio.input.getAudioTracks()) {
                track.addEventListener?.(
                    'ended',
                    () => {
                        if (current.current !== capture) return;
                        setError(
                            'Micro đã ngắt kết nối. Bản ghi đã được dừng.',
                        );
                        stop();
                    },
                    { signal: capture.controller.signal },
                );
            }
            recorder.start();
            audio.resume();
            capture.beganAt = performance.now();
            setAnalyser(audio.analyser);
            setPhase('recording');
            return true;
        } catch (cause) {
            if (current.current !== capture) return false;
            discardCapture();
            setAnalyser(null);
            setPhase('idle');
            setError(
                cause instanceof DOMException &&
                    cause.name === 'NotAllowedError'
                    ? 'Bạn cần cấp quyền micro để ghi âm.'
                    : 'Không thể ghi âm. Kiểm tra micro hoặc nhập câu trả lời bằng văn bản.',
            );
            return false;
        }
    }

    function pause() {
        const capture = current.current;
        const recorder = capture?.recorder;
        if (
            !capture ||
            recorder?.state !== 'recording' ||
            capture.pausing ||
            capture.stopping
        )
            return;
        capture.pausing = true;
        const finish = () => {
            if (
                current.current !== capture ||
                capture.stopping ||
                recorder.state !== 'recording'
            )
                return;
            capture.pausing = false;
            recorder.pause();
            stopClock(capture);
            capture.audio?.input.getAudioTracks().forEach((track) => {
                track.enabled = false;
            });
            setPhase('paused');
        };
        const drain = capture.audio?.flush();
        if (drain) void drain.then(finish);
        else finish();
    }

    function resume() {
        const capture = current.current;
        if (capture?.recorder?.state !== 'paused' || capture.stopping)
            return false;
        capture.audio?.input.getAudioTracks().forEach((track) => {
            track.enabled = true;
        });
        capture.recorder.resume();
        capture.audio?.resume();
        capture.beganAt = performance.now();
        setPhase('recording');
        return true;
    }

    return {
        supported,
        phase,
        analyser,
        recording,
        deleteRecording,
        error,
        start,
        stop,
        pause,
        resume,
    };
}
