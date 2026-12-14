'use client';

import { useEffect, useRef } from 'react';

export function AudioWaveform({
    analyser = null,
    peaks,
    progress = 0,
    wide = false,
    frozen = false,
}: {
    analyser?: AnalyserNode | null;
    peaks?: readonly number[];
    progress?: number;
    wide?: boolean;
    frozen?: boolean;
}) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const paintRef = useRef<(() => void) | null>(null);
    const playbackProgress = useRef(0);
    const lastSamples = useRef<Uint8Array<ArrayBuffer> | null>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        const context = canvas?.getContext('2d');
        if (!canvas || !context) return;
        const samples = frozen
            ? (lastSamples.current ?? new Uint8Array(0))
            : new Uint8Array(analyser?.frequencyBinCount ?? 0);
        if (!frozen) lastSamples.current = samples;
        const color = getComputedStyle(canvas).color;
        let frame = 0;
        let width = 0;
        let height = 0;

        function paint() {
            if (!context) return;
            const barWidth = 3;
            const step = 7;
            const count = Math.min(64, Math.floor(width / step));
            const offset = (width - (count * step - (step - barWidth))) / 2;
            context.clearRect(0, 0, width, height);
            context.fillStyle = color;
            if (!frozen) analyser?.getByteFrequencyData(samples);
            for (let index = 0; index < count; index++) {
                // Read the lower bands on both sides, where speech has most of its energy.
                const distance = Math.abs(((index + 0.5) / count) * 2 - 1);
                const bin = Math.floor(distance * samples.length * 0.55);
                const fraction = (index + 0.5) / count;
                const level = peaks
                    ? (peaks[Math.floor(fraction * peaks.length)] ?? 0)
                    : Math.max(0, ((samples[bin] ?? 0) - 18) / 237);
                const barHeight = 4 + level * (height - 8);
                context.globalAlpha = peaks
                    ? fraction <= playbackProgress.current
                        ? 1
                        : 0.23
                    : 0.2 + level * 0.8;
                context.beginPath();
                context.roundRect(
                    offset + index * step,
                    (height - barHeight) / 2,
                    barWidth,
                    barHeight,
                    2,
                );
                context.fill();
            }
        }

        function resize() {
            if (!canvas || !context) return;
            width = canvas.clientWidth;
            height = canvas.clientHeight;
            const scale = window.devicePixelRatio || 1;
            canvas.width = Math.round(width * scale);
            canvas.height = Math.round(height * scale);
            context.setTransform(scale, 0, 0, scale, 0, 0);
            paint();
        }

        function animate() {
            paint();
            frame = requestAnimationFrame(animate);
        }

        paintRef.current = paint;
        resize();
        const resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(canvas);
        if (analyser && !frozen) frame = requestAnimationFrame(animate);
        return () => {
            paintRef.current = null;
            resizeObserver.disconnect();
            cancelAnimationFrame(frame);
        };
    }, [analyser, peaks, frozen]);

    useEffect(() => {
        playbackProgress.current = progress;
        if (peaks) paintRef.current?.();
    }, [peaks, progress]);

    return (
        <canvas
            ref={canvasRef}
            aria-hidden="true"
            className={
                wide
                    ? 'text-primary block h-16 w-full'
                    : 'text-primary block h-16 w-full max-w-[448px]'
            }
        />
    );
}
