import assert from 'node:assert/strict';
import { test } from 'node:test';

test('the shipped WASM handles audio render blocks and drains the final partial frame', async () => {
    type Processor = {
        port: { onmessage: (message: { data: string }) => void };
        process: (
            inputs: Float32Array[][],
            outputs: Float32Array[][],
        ) => boolean;
    };
    const messages: string[] = [];
    let ProcessorClass!: new () => Processor;
    Object.assign(globalThis, {
        AudioWorkletProcessor: class {
            port = { postMessage: (message: string) => messages.push(message) };
        },
        registerProcessor: (
            _name: string,
            processor: typeof ProcessorClass,
        ) => {
            ProcessorClass = processor;
        },
        sampleRate: 48000,
    });
    const workletURL = new URL(
        '../../public/audio/rnnoise-processor.js',
        import.meta.url,
    );
    const { applyVoiceGain } = await import(workletURL.href);
    assert.equal(applyVoiceGain(0), 0);
    assert.equal(applyVoiceGain(0.25), 0.45);
    assert.ok(applyVoiceGain(1) > 0.75 && applyVoiceGain(1) < 1);
    assert.equal(applyVoiceGain(-1), -applyVoiceGain(1));
    const processor = new ProcessorClass();
    assert.deepEqual(messages, ['ready']);
    processor.port.onmessage({ data: 'resume' });

    const blockSize = 128;
    const frameSize = 480;
    const input = Float32Array.from(
        { length: 14 * blockSize },
        (_, index) => Math.sin(index * 0.026) * (index < 1440 ? 0.12 : 0.28),
    );
    const actual: number[] = [];
    for (let index = 0; index < input.length; index += blockSize) {
        const output = new Float32Array(blockSize);
        assert.equal(
            processor.process(
                [[input.subarray(index, index + blockSize)]],
                [[output]],
            ),
            true,
        );
        actual.push(...output);
    }
    processor.port.onmessage({ data: 'flush' });
    for (let index = 0; index < 20 && !messages.includes('flushed'); index++) {
        const output = new Float32Array(blockSize);
        processor.process([[]], [[output]]);
        actual.push(...output);
    }
    assert.deepEqual(messages, ['ready', 'flushed']);

    const wasmURL = new URL('./rnnoise-jitsi-0.2.1.js', workletURL);
    const { default: createModule } = await import(wasmURL.href);
    const wasm = createModule();
    const state = wasm._rnnoise_create(0);
    const pointer = wasm._malloc(frameSize * Float32Array.BYTES_PER_ELEMENT);
    const offset = pointer / Float32Array.BYTES_PER_ELEMENT;
    const expected: number[] = [];
    try {
        const paddedLength = Math.ceil(input.length / frameSize) * frameSize;
        for (
            let start = 0;
            start < paddedLength + 2 * frameSize;
            start += frameSize
        ) {
            for (let index = 0; index < frameSize; index++) {
                wasm.HEAPF32[offset + index] =
                    (input[start + index] ?? 0) * 32768;
            }
            const probability = wasm._rnnoise_process_frame(
                state,
                pointer,
                pointer,
            );
            assert.ok(probability >= 0 && probability <= 1);
            for (let index = 0; index < frameSize; index++) {
                expected.push(
                    Math.fround(
                        applyVoiceGain(wasm.HEAPF32[offset + index] / 32768),
                    ),
                );
            }
        }
        assert.deepEqual(
            actual.slice(frameSize - 1, frameSize - 1 + expected.length),
            expected,
        );
        assert.ok(
            actual
                .slice(input.length)
                .some((sample) => Math.abs(sample) > 0.001),
        );
        assert.ok(
            expected
                .slice(-frameSize)
                .some((sample) => Math.abs(sample) > 0.001),
        );
    } finally {
        wasm._rnnoise_destroy(state);
        wasm._free(pointer);
        processor.port.onmessage({ data: 'dispose' });
    }
});
