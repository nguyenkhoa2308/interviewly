const RNNOISE_RATE = 48000;
const WORKLET_PATH = '/audio/rnnoise-processor.js';
const INIT_TIMEOUT = 5000;
const FLUSH_TIMEOUT = 350;

type AudioMode = 'rnnoise' | 'native' | 'standard';

export type MicrophoneAudio = {
    stream: MediaStream;
    input: MediaStream;
    analyser: AnalyserNode | null;
    mode: AudioMode;
    settings: MediaTrackSettings;
    resume: () => void;
    flush: () => Promise<void> | undefined;
    close: () => void;
};

function bounded<T>(task: Promise<T>, signal: AbortSignal, timeout: number) {
    let cleanup = () => {};
    return new Promise<T>((resolve, reject) => {
        const abort = () => reject(signal.reason);
        const timer = window.setTimeout(
            () => reject(new Error('Audio setup timed out')),
            timeout,
        );
        signal.addEventListener('abort', abort, { once: true });
        if (signal.aborted) abort();
        void task.then(resolve, reject);
        cleanup = () => {
            signal.removeEventListener('abort', abort);
            window.clearTimeout(timer);
        };
    }).finally(() => cleanup());
}

function createContext() {
    try {
        return new AudioContext({ sampleRate: RNNOISE_RATE });
    } catch {
        try {
            return new AudioContext();
        } catch {
            return null;
        }
    }
}

function inputConstraints(media: MediaDevices): MediaTrackConstraints {
    const supported = media.getSupportedConstraints?.() ?? {};
    return {
        ...(supported.echoCancellation && { echoCancellation: true }),
        ...(supported.autoGainControl && { autoGainControl: false }),
        ...(supported.noiseSuppression && { noiseSuppression: true }),
        ...(supported.channelCount && { channelCount: 1 }),
    };
}

function stopTracks(stream: MediaStream | undefined) {
    stream?.getTracks().forEach((track) => track.stop());
}

async function acquire(
    media: MediaDevices,
    audio: boolean | MediaTrackConstraints,
    signal: AbortSignal,
) {
    const stream = await media.getUserMedia({ audio });
    if (signal.aborted) {
        stopTracks(stream);
        signal.throwIfAborted();
    }
    return stream;
}

function isConstraintError(error: unknown) {
    return (
        error instanceof DOMException &&
        ['OverconstrainedError', 'NotSupportedError'].includes(error.name)
    );
}

export async function openMicrophoneAudio(
    signal: AbortSignal,
    onProcessorError: () => void,
): Promise<MicrophoneAudio> {
    signal.throwIfAborted();
    const media = navigator.mediaDevices;
    const preferences = inputConstraints(media);
    // Allocate and resume during the user gesture. The Web Audio graph resamples
    // device input to its own clock, including microphones that run at 44.1 kHz.
    const context = createContext();
    const resumed = context?.resume?.().catch(() => {});
    const canUseRnnoise =
        context?.sampleRate === RNNOISE_RATE &&
        context.audioWorklet &&
        typeof AudioWorkletNode === 'function' &&
        typeof WebAssembly === 'object';
    let input: MediaStream | undefined;
    let source: MediaStreamAudioSourceNode | undefined;
    let analyser: AnalyserNode | null = null;
    let destination: MediaStreamAudioDestinationNode | undefined;
    let processor: AudioWorkletNode | undefined;
    let completeFlush: (() => void) | undefined;
    let flushing: Promise<void> | undefined;
    let closed = false;

    function discardProcessor() {
        if (processor) {
            processor.onprocessorerror = null;
            processor.port.onmessage = null;
            processor.port.postMessage('dispose');
            processor.port.close();
            processor.disconnect();
            processor = undefined;
        }
        stopTracks(destination?.stream);
        destination?.disconnect();
        destination = undefined;
    }

    function close() {
        if (closed) return;
        closed = true;
        signal.removeEventListener('abort', close);
        completeFlush?.();
        source?.disconnect?.();
        analyser?.disconnect?.();
        discardProcessor();
        stopTracks(input);
        if (context) void context.close().catch(() => {});
    }

    async function acquireWithFallback() {
        try {
            const audio = Object.keys(preferences).length ? preferences : true;
            return await acquire(media, audio, signal);
        } catch (error) {
            signal.throwIfAborted();
            if (!isConstraintError(error) || !Object.keys(preferences).length)
                throw error;
            return await acquire(media, true, signal);
        }
    }

    signal.addEventListener('abort', close, { once: true });
    try {
        const requestWithoutSuppression = Boolean(
            canUseRnnoise && preferences.noiseSuppression,
        );
        if (requestWithoutSuppression) {
            // Some browsers only accept changes to audio processing when opening a track.
            try {
                input = await acquire(
                    media,
                    { ...preferences, noiseSuppression: { exact: false } },
                    signal,
                );
            } catch (error) {
                signal.throwIfAborted();
                if (!isConstraintError(error)) throw error;
            }
        }
        const openedWithoutSuppression = input !== undefined;
        input ??= await acquireWithFallback();
        let track = input.getAudioTracks()[0];
        const nativeSuppression = track?.getSettings?.().noiseSuppression;

        if (
            canUseRnnoise &&
            (nativeSuppression === false ||
                (!preferences.noiseSuppression && nativeSuppression !== true))
        ) {
            try {
                await bounded(
                    Promise.all([
                        context.audioWorklet.addModule(WORKLET_PATH),
                        resumed,
                    ]),
                    signal,
                    INIT_TIMEOUT,
                );
                const worklet = new AudioWorkletNode(
                    context,
                    'interviewly-rnnoise',
                    {
                        numberOfInputs: 1,
                        numberOfOutputs: 1,
                        channelCount: 1,
                        channelCountMode: 'explicit',
                        outputChannelCount: [1],
                    },
                );
                processor = worklet;
                destination = context.createMediaStreamDestination();
                destination.channelCount = 1;
                let failed = false;
                const ready = new Promise<void>((resolve, reject) => {
                    const failInitialization = () => {
                        failed = true;
                        reject(new Error('RNNoise processor failed'));
                    };
                    worklet.onprocessorerror = failInitialization;
                    worklet.port.onmessage = ({ data }) => {
                        if (data === 'ready') resolve();
                        if (data === 'failed') failInitialization();
                    };
                });
                worklet.connect(destination);
                await bounded(ready, signal, INIT_TIMEOUT);
                if (failed) throw new Error('RNNoise processor failed');
                source = context.createMediaStreamSource(input);
                analyser = context.createAnalyser();
                source.connect(worklet);
                worklet.connect(analyser);
                const fail = () => {
                    completeFlush?.();
                    onProcessorError();
                };
                worklet.onprocessorerror = fail;
                worklet.port.onmessage = ({ data }) => {
                    if (data === 'flushed') completeFlush?.();
                    if (data === 'failed') fail();
                };
            } catch {
                source?.disconnect?.();
                analyser?.disconnect?.();
                source = undefined;
                analyser = null;
                discardProcessor();
                signal.throwIfAborted();
            }
        }
        signal.throwIfAborted();
        if (
            !processor &&
            openedWithoutSuppression &&
            nativeSuppression !== true
        ) {
            stopTracks(input);
            input = undefined;
            input = await acquireWithFallback();
            track = input.getAudioTracks()[0];
        }
        if (
            !processor &&
            preferences.noiseSuppression &&
            track.getSettings().noiseSuppression === false
        ) {
            try {
                await bounded(
                    track.applyConstraints({
                        ...preferences,
                        noiseSuppression: { exact: true },
                    }),
                    signal,
                    INIT_TIMEOUT,
                );
            } catch {
                signal.throwIfAborted();
            }
        }
        if (context && !source) {
            try {
                source = context.createMediaStreamSource(input);
                analyser = context.createAnalyser();
                source.connect(analyser);
            } catch {
                source?.disconnect?.();
                analyser?.disconnect?.();
                analyser = null;
            }
        }
        if (analyser) {
            analyser.fftSize = 256;
            analyser.smoothingTimeConstant = 0.8;
        }
        const settings = track?.getSettings?.() ?? {};
        return {
            input,
            stream: destination?.stream ?? input,
            analyser,
            settings,
            mode: processor
                ? 'rnnoise'
                : settings.noiseSuppression
                  ? 'native'
                  : 'standard',
            resume: () => processor?.port.postMessage('resume'),
            flush() {
                if (!processor || signal.aborted) return undefined;
                if (flushing) return flushing;
                const completion = new Promise<void>((resolve) => {
                    completeFlush = resolve;
                });
                processor.port.postMessage('flush');
                flushing = bounded(completion, signal, FLUSH_TIMEOUT)
                    .catch(() => {})
                    .finally(() => {
                        completeFlush = undefined;
                        flushing = undefined;
                    });
                return flushing;
            },
            close,
        };
    } catch (error) {
        close();
        throw error;
    }
}
