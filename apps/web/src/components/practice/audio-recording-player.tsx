'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Pause, Play, RotateCcw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import type { RecordedAudio } from '@/hooks/use-audio-recorder';
import { AudioWaveform } from './audio-waveform';

const emptyPeaks: readonly number[] = [];

export function formatElapsed(seconds: number) {
    const whole = Math.floor(seconds);
    return [Math.floor(whole / 60), whole % 60]
        .map((part) => String(part).padStart(2, '0'))
        .join(':');
}

async function analyseRecording(blob: Blob) {
    const context = new OfflineAudioContext(1, 1, 16000);
    const audio = await context.decodeAudioData(await blob.arrayBuffer());
    const samples = audio.getChannelData(0);
    const count = Math.min(128, samples.length);
    const peaks = Array.from({ length: count }, (_, index) => {
        let peak = 0;
        const start = Math.floor((index * samples.length) / count);
        const end = Math.floor(((index + 1) * samples.length) / count);
        for (let sample = start; sample < end; sample++) {
            peak = Math.max(peak, Math.abs(samples[sample]));
        }
        return Math.min(1, peak * 2);
    });
    return { peaks, duration: audio.duration };
}

export function AudioRecordingPlayer({
    recording,
    disabled,
    onRecordAgain,
    restarting,
    microphoneError,
}: {
    recording: RecordedAudio;
    disabled: boolean;
    onRecordAgain: () => void;
    restarting: boolean;
    microphoneError: string | null;
}) {
    const audio = useRef<HTMLAudioElement>(null);
    const [decoded, setDecoded] =
        useState<Awaited<ReturnType<typeof analyseRecording>>>();
    const [mediaDuration, setMediaDuration] = useState(0);
    const [time, setTime] = useState(0);
    const [playing, setPlaying] = useState(false);
    const [error, setError] = useState(false);
    const duration = mediaDuration || decoded?.duration || recording.duration;

    useEffect(() => {
        const player = audio.current;
        return () => {
            if (player && !player.paused) player.pause();
        };
    }, []);

    useEffect(() => {
        if (typeof OfflineAudioContext !== 'function') return;
        let cancelled = false;
        void analyseRecording(recording.blob)
            .then((result) => {
                if (!cancelled) setDecoded(result);
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [recording.blob]);

    useEffect(() => {
        if (!playing) return;
        let frame: number;
        function update() {
            if (audio.current) setTime(audio.current.currentTime);
            frame = requestAnimationFrame(update);
        }
        frame = requestAnimationFrame(update);
        return () => cancelAnimationFrame(frame);
    }, [playing]);

    useEffect(() => {
        if (disabled && playing) audio.current?.pause();
    }, [disabled, playing]);

    async function togglePlayback() {
        const player = audio.current;
        if (!player) return;
        if (!player.paused) {
            player.pause();
            return;
        }
        setError(false);
        if (player.ended) player.currentTime = 0;
        try {
            await player.play();
        } catch {
            if (audio.current === player) setError(true);
        }
    }

    return (
        <div className="border-primary/12 flex w-full flex-col overflow-hidden rounded-2xl border">
            <audio
                ref={audio}
                src={recording.url}
                preload="metadata"
                hidden
                onDurationChange={(event) => {
                    const value = event.currentTarget.duration;
                    setMediaDuration(
                        Number.isFinite(value) && value > 0 ? value : 0,
                    );
                }}
                onTimeUpdate={(event) =>
                    setTime(event.currentTarget.currentTime)
                }
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={() => setPlaying(false)}
                onError={() => setError(true)}
            />
            <div
                role="status"
                className="flex items-start gap-3 bg-emerald-500/8 px-4 py-4 text-left text-emerald-800 sm:px-6 sm:py-5 dark:text-emerald-300"
            >
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-emerald-700 text-white">
                    <Check aria-hidden="true" className="size-5" />
                </span>
                <div>
                    <p className="font-bold">Đã ghi âm thành công!</p>
                    <p className="mt-0.5 text-sm">
                        Bạn có thể nghe lại, sửa bản chép lời hoặc ghi âm lại.
                    </p>
                </div>
            </div>
            <div className="mx-auto grid w-full max-w-xl grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-4 pt-5 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:px-6">
                <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={playing ? 'Tạm dừng nghe' : 'Phát âm thanh'}
                    className="border-primary/20! bg-card hover:bg-primary/8! size-11 rounded-full!"
                    disabled={disabled}
                    onClick={() => void togglePlayback()}
                >
                    {playing ? (
                        <Pause aria-hidden="true" className="fill-current" />
                    ) : (
                        <Play aria-hidden="true" className="fill-current" />
                    )}
                </Button>
                <div className="focus-within:outline-primary relative w-full rounded-lg focus-within:outline-2 focus-within:outline-offset-2 [&>canvas]:h-9">
                    <AudioWaveform
                        wide
                        peaks={decoded?.peaks ?? emptyPeaks}
                        progress={
                            duration > 0 ? Math.min(time / duration, 1) : 0
                        }
                    />
                    <input
                        type="range"
                        aria-label="Vị trí phát"
                        aria-valuetext={`${formatElapsed(time)} trên ${formatElapsed(duration)}`}
                        min={0}
                        max={duration}
                        step={0.1}
                        value={Math.min(time, duration)}
                        disabled={disabled || duration === 0}
                        onChange={(event) => {
                            const value = event.currentTarget.valueAsNumber;
                            if (audio.current)
                                audio.current.currentTime = value;
                            setTime(value);
                        }}
                        className="absolute inset-0 m-0 size-full cursor-ew-resize opacity-0 disabled:cursor-default"
                    />
                </div>
                <p className="text-muted-foreground col-start-2 text-right text-sm whitespace-nowrap tabular-nums sm:col-start-auto">
                    <strong className="text-foreground text-lg">
                        {formatElapsed(time)}
                    </strong>
                    {' / '}
                    {formatElapsed(duration)}
                </p>
            </div>
            <div className="flex w-full flex-wrap justify-center gap-3 px-4 pt-4 pb-5">
                <Button
                    type="button"
                    size="lg"
                    className="min-w-32 !rounded-full font-bold"
                    disabled={disabled}
                    onClick={() => void togglePlayback()}
                >
                    {playing ? (
                        <Pause aria-hidden="true" />
                    ) : (
                        <Play aria-hidden="true" />
                    )}
                    {playing ? 'Tạm dừng phát' : 'Nghe lại'}
                </Button>
                <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="border-primary/25! bg-card hover:bg-primary/8! min-w-32 !rounded-full font-bold"
                    disabled={disabled}
                    onClick={() => {
                        if (audio.current && !audio.current.paused)
                            audio.current.pause();
                        onRecordAgain();
                    }}
                >
                    <RotateCcw aria-hidden="true" />{' '}
                    {restarting ? 'Đang mở micro…' : 'Ghi âm lại'}
                </Button>
            </div>
            {microphoneError && (
                <p role="alert" className="text-destructive px-4 pb-4 text-sm">
                    {microphoneError}
                </p>
            )}
            {error && (
                <p role="alert" className="text-destructive text-sm">
                    Không thể phát bản ghi này.
                </p>
            )}
        </div>
    );
}
