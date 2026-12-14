/* global AudioWorkletProcessor, registerProcessor, sampleRate */

import createRnnoise from './rnnoise-jitsi-0.2.1.js';

const frameSize = 480;
const pcmScale = 32768;
const queueSize = frameSize * 4;
const voiceGain = 1.8;
const peakKnee = 0.75;

export function applyVoiceGain(sample) {
    const boosted = sample * voiceGain;
    const excess = Math.abs(boosted) - peakKnee;
    if (excess <= 0) return boosted;
    const headroom = 1 - peakKnee;
    // A soft knee protects loud peaks without adding delay to the recording.
    return (
        Math.sign(boosted) *
        (peakKnee + headroom * (excess / (excess + headroom)))
    );
}

class RnnoiseProcessor extends AudioWorkletProcessor {
    constructor() {
        super();
        this.frame = new Float32Array(frameSize);
        this.queue = new Float32Array(queueSize);
        this.used = 0;
        this.read = 0;
        this.write = 0;
        this.active = false;
        this.flushPending = false;
        this.flushRendered = false;
        this.disposed = false;

        try {
            if (sampleRate !== 48000)
                throw new Error('Expected a 48 kHz graph');
            this.wasm = createRnnoise();
            this.state = this.wasm._rnnoise_create(0);
            this.pcm = this.wasm._malloc(
                frameSize * Float32Array.BYTES_PER_ELEMENT,
            );
            if (!this.state || !this.pcm)
                throw new Error('RNNoise allocation failed');
            this.port.onmessage = ({ data }) => {
                try {
                    this.handleMessage(data);
                } catch {
                    this.fail();
                }
            };
            this.port.postMessage('ready');
        } catch {
            this.fail();
        }
    }

    handleMessage(message) {
        if (message === 'dispose') this.dispose();
        if (this.disposed) return;
        if (message === 'resume') this.active = true;
        if (message !== 'flush') return;
        if (this.active) {
            this.active = false;
            if (this.used) {
                this.frame.fill(0, this.used);
                this.enqueueFrame();
            }
            // RNNoise reuses the previous spectrum and the overlap-add tail.
            // Two zero frames drain both before notifying the recorder.
            this.frame.fill(0);
            this.enqueueFrame();
            this.enqueueFrame();
        }
        this.flushPending = true;
    }

    enqueueFrame() {
        const offset = this.pcm / Float32Array.BYTES_PER_ELEMENT;
        this.wasm.HEAPF32.set(this.frame, offset);
        // Speech probability is intentionally not used to gate audio.
        this.wasm._rnnoise_process_frame(this.state, this.pcm, this.pcm);
        const heap = this.wasm.HEAPF32;
        for (let index = 0; index < frameSize; index++) {
            const sample = heap[offset + index] / pcmScale;
            this.queue[this.write++ % queueSize] = applyVoiceGain(sample);
        }
        this.used = 0;
    }

    process(inputs, outputs) {
        if (this.disposed) return false;
        const input = inputs[0]?.[0];
        const output = outputs[0]?.[0];
        if (!output) return true;

        try {
            if (this.flushRendered) {
                // The previous block has now reached the destination.
                this.flushRendered = false;
                this.flushPending = false;
                this.port.postMessage('flushed');
            }
            for (let index = 0; index < output.length; index++) {
                if (this.active && input) {
                    this.frame[this.used++] = input[index] * pcmScale;
                    if (this.used === frameSize) this.enqueueFrame();
                }
                output[index] =
                    this.read < this.write
                        ? this.queue[this.read++ % queueSize]
                        : 0;
            }
            if (this.flushPending && this.read === this.write)
                this.flushRendered = true;
            return true;
        } catch {
            output.fill(0);
            this.fail();
            return false;
        }
    }

    fail() {
        this.port.postMessage('failed');
        this.dispose();
    }

    dispose() {
        this.disposed = true;
        if (this.state) this.wasm._rnnoise_destroy(this.state);
        if (this.pcm) this.wasm._free(this.pcm);
        this.state = 0;
        this.pcm = 0;
        this.wasm = null;
        this.port.onmessage = null;
    }
}

registerProcessor('interviewly-rnnoise', RnnoiseProcessor);
