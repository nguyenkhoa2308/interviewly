import { afterEach, describe, expect, it, vi } from 'vitest';
import { openMicrophoneAudio } from './microphone-audio';

const originalMediaDevices = Object.getOwnPropertyDescriptor(
    navigator,
    'mediaDevices',
);

function setup() {
    const settings = {
        sampleRate: 44100,
        noiseSuppression: true,
        echoCancellation: true,
        autoGainControl: false,
    };
    const track = {
        getSettings: () => ({ ...settings }),
        stop: vi.fn(),
        applyConstraints: vi.fn(async (requested: MediaTrackConstraints) => {
            const suppression = requested.noiseSuppression;
            if (
                typeof suppression === 'object' &&
                suppression.exact !== undefined
            ) {
                settings.noiseSuppression = suppression.exact;
            }
        }),
    };
    const outputTrack = { stop: vi.fn() };
    const microphone = {
        getTracks: () => [track],
        getAudioTracks: () => [track],
    };
    const destination = {
        stream: { getTracks: () => [outputTrack] },
        disconnect: vi.fn(),
    };
    const analyser = { disconnect: vi.fn() };
    const source = { connect: vi.fn(), disconnect: vi.fn() };
    const loadModule = vi.fn().mockResolvedValue(undefined);
    const close = vi.fn().mockResolvedValue(undefined);
    const getUserMedia = vi.fn(async ({ audio }: MediaStreamConstraints) => {
        const value =
            typeof audio === 'object' ? audio.noiseSuppression : undefined;
        if (typeof value === 'object' && value.exact !== undefined)
            settings.noiseSuppression = value.exact;
        if (typeof value === 'boolean') settings.noiseSuppression = value;
        return microphone;
    });
    const post = vi.fn();
    const connect = vi.fn();
    const workletStatus = { value: 'ready' };
    const worklets: FakeWorklet[] = [];
    class FakeWorklet {
        onprocessorerror?: () => void;
        port = {
            onmessage: vi.fn<(message: { data: string }) => void>(),
            close: vi.fn(),
            postMessage: post,
        };
        constructor() {
            worklets.push(this);
        }
        connect(target: unknown) {
            connect(target);
            if (target === destination)
                queueMicrotask(() =>
                    this.port.onmessage({ data: workletStatus.value }),
                );
        }
        disconnect = vi.fn();
    }
    vi.stubGlobal(
        'AudioContext',
        class {
            sampleRate = 48000;
            resume = vi.fn().mockResolvedValue(undefined);
            close = close;
            audioWorklet = { addModule: loadModule };
            createMediaStreamDestination = () => destination;
            createMediaStreamSource = () => source;
            createAnalyser = () => analyser;
        },
    );
    vi.stubGlobal('AudioWorkletNode', FakeWorklet);
    Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: {
            getUserMedia,
            getSupportedConstraints: () => ({
                noiseSuppression: true,
                echoCancellation: true,
                autoGainControl: true,
                channelCount: true,
            }),
        },
    });
    return {
        microphone,
        track,
        outputTrack,
        analyser,
        destination,
        source,
        loadModule,
        close,
        getUserMedia,
        post,
        connect,
        workletStatus,
        worklet: () => worklets[0],
    };
}

describe('microphone processing graph', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        if (originalMediaDevices)
            Object.defineProperty(
                navigator,
                'mediaDevices',
                originalMediaDevices,
            );
        else Reflect.deleteProperty(navigator, 'mediaDevices');
    });

    it('resamples via a 48 kHz context and selects the same processed source for the analyser and recording', async () => {
        const mocks = setup();
        const controller = new AbortController();
        const audio = await openMicrophoneAudio(controller.signal, vi.fn());
        expect(mocks.loadModule).toHaveBeenCalledWith(
            '/audio/rnnoise-processor.js',
        );
        expect(audio.mode).toBe('rnnoise');
        expect(audio.settings).toMatchObject({
            sampleRate: 44100,
            noiseSuppression: false,
            echoCancellation: true,
            autoGainControl: false,
        });
        expect(mocks.source.connect).toHaveBeenCalledWith(mocks.worklet());
        expect(mocks.connect).toHaveBeenCalledWith(mocks.destination);
        expect(mocks.connect).toHaveBeenCalledWith(mocks.analyser);
        expect(audio.stream).toBe(mocks.destination.stream);

        audio.resume();
        const drain = audio.flush();
        expect(mocks.post.mock.calls).toEqual([['resume'], ['flush']]);
        expect(audio.flush()).toBe(drain);
        mocks.worklet().port.onmessage({ data: 'flushed' });
        await drain;
        controller.abort();
        audio.close();
        expect(mocks.track.stop).toHaveBeenCalledOnce();
        expect(mocks.outputTrack.stop).toHaveBeenCalledOnce();
        expect(mocks.worklet().disconnect).toHaveBeenCalledOnce();
        expect(mocks.close).toHaveBeenCalledOnce();
    });

    it.each([
        'asset failure',
        'WASM initialization failure',
        'processor missing',
        'native constraints unavailable',
    ] as const)(
        'keeps a working recording when there is %s',
        async (scenario) => {
            const mocks = setup();
            if (scenario === 'asset failure')
                mocks.loadModule.mockRejectedValue(new Error('Asset 404'));
            if (scenario === 'WASM initialization failure')
                mocks.workletStatus.value = 'failed';
            if (scenario === 'processor missing')
                vi.stubGlobal('AudioWorkletNode', undefined);
            if (scenario === 'native constraints unavailable') {
                mocks.loadModule.mockRejectedValue(new Error('Asset 404'));
                mocks.getUserMedia
                    .mockRejectedValueOnce(
                        new DOMException('Unsupported', 'OverconstrainedError'),
                    )
                    .mockRejectedValueOnce(
                        new DOMException('Unsupported', 'OverconstrainedError'),
                    );
                mocks.track.getSettings = () => ({
                    sampleRate: 44100,
                    noiseSuppression: false,
                    echoCancellation: false,
                    autoGainControl: false,
                });
                mocks.track.applyConstraints.mockRejectedValue(
                    new DOMException('Unsupported', 'OverconstrainedError'),
                );
            }
            const audio = await openMicrophoneAudio(
                new AbortController().signal,
                vi.fn(),
            );
            expect(audio.mode).toBe(
                scenario === 'native constraints unavailable'
                    ? 'standard'
                    : 'native',
            );
            expect(audio.stream).toBe(mocks.microphone);
            expect(mocks.source.connect).toHaveBeenCalledWith(mocks.analyser);
            expect(mocks.getUserMedia.mock.calls[0][0]).toEqual({
                audio: {
                    noiseSuppression:
                        scenario === 'processor missing'
                            ? true
                            : { exact: false },
                    echoCancellation: true,
                    autoGainControl: false,
                    channelCount: 1,
                },
            });
            if (scenario === 'native constraints unavailable')
                expect(mocks.getUserMedia).toHaveBeenLastCalledWith({
                    audio: true,
                });
            else expect(mocks.track.applyConstraints).not.toHaveBeenCalled();
            audio.close();
        },
    );

    it('does not retry a denied microphone permission', async () => {
        const mocks = setup();
        mocks.getUserMedia.mockRejectedValue(
            new DOMException('Permission denied', 'NotAllowedError'),
        );
        await expect(
            openMicrophoneAudio(new AbortController().signal, vi.fn()),
        ).rejects.toMatchObject({ name: 'NotAllowedError' });
        expect(mocks.getUserMedia).toHaveBeenCalledOnce();
        expect(mocks.close).toHaveBeenCalledOnce();
    });
});
