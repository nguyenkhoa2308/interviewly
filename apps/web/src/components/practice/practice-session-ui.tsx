'use client';

import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import {
    Bold,
    Copy,
    AudioLines,
    CodeXml,
    FileText,
    Info,
    Italic,
    LayoutGrid,
    Link2,
    List,
    ListOrdered,
    Mic,
    Pause,
    Pencil,
    Quote,
    Square,
    Sparkles,
    Clock3,
} from 'lucide-react';
import { Popover } from 'radix-ui';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useInterviewSpeechRecognition } from '@/hooks/interview/use-interview-speech';
import { useAudioRecorder } from '@/hooks/use-audio-recorder';
import { cn } from '@/lib/utils';
import { AudioWaveform } from './audio-waveform';
import { AudioRecordingPlayer, formatElapsed } from './audio-recording-player';

export const sessionSurface =
    'min-w-0 rounded-[20px] bg-card/90 shadow-[0_1px_4px_#5631940d,0_8px_16px_-11px_#673cb246]';

export function PracticeSessionHeader({
    subtitle,
    position,
    total,
    answered = 0,
    startedAt,
    timerRunning = true,
    end,
    picker,
    focusRef,
}: {
    subtitle: string;
    position: number;
    total: number;
    answered?: number;
    startedAt: number;
    timerRunning?: boolean;
    end: ReactNode;
    picker?: ReactNode;
    focusRef?: Ref<HTMLHeadingElement>;
}) {
    const [initialElapsed] = useState(() => Date.now() - startedAt);
    const [elapsed, setElapsed] = useState(Math.floor(initialElapsed / 1000));
    const elapsedBeforeRun = useRef(initialElapsed);
    useEffect(() => {
        if (!timerRunning) return;
        const resumedAt = performance.now();
        const elapsedSinceStart = () =>
            elapsedBeforeRun.current + performance.now() - resumedAt;
        const timer = window.setInterval(
            () => setElapsed(Math.floor(elapsedSinceStart() / 1000)),
            1000,
        );
        return () => {
            window.clearInterval(timer);
            elapsedBeforeRun.current = elapsedSinceStart();
        };
    }, [timerRunning]);
    const segments = Math.min(total, 10);
    return (
        <section
            className={cn(
                sessionSurface,
                'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-4 px-4 py-4 sm:px-5 @min-[850px]/session:grid-cols-[minmax(12rem,1fr)_minmax(14rem,1.6fr)_minmax(max-content,1.2fr)] @min-[850px]/session:gap-x-6',
            )}
        >
            <div className="@min-[850px]/session:border-primary/15 flex min-w-0 items-center gap-2.5 sm:gap-3.5 @min-[850px]/session:border-r @min-[850px]/session:pr-4">
                <span className="border-primary/12 bg-primary/6 text-primary grid size-10 shrink-0 place-items-center rounded-xl border sm:size-12">
                    <LayoutGrid
                        aria-hidden="true"
                        className="size-5 sm:size-6"
                    />
                </span>
                <div className="min-w-0">
                    <h1 className="text-base leading-tight font-extrabold tracking-tight sm:text-xl">
                        Phiên luyện tập
                    </h1>
                    <p
                        className="text-muted-foreground mt-0.5 truncate text-xs font-medium sm:text-sm"
                        title={subtitle}
                    >
                        {subtitle}
                    </p>
                </div>
            </div>
            <div className="col-span-2 col-start-1 row-start-2 min-w-0 @min-[850px]/session:col-span-1 @min-[850px]/session:col-start-2 @min-[850px]/session:row-start-1">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <h2
                        ref={focusRef}
                        tabIndex={-1}
                        className="text-primary text-base leading-tight font-extrabold whitespace-nowrap tabular-nums sm:text-lg"
                    >
                        Câu {position}/{total}
                    </h2>
                    {picker}
                </div>
                <div
                    className="flex gap-1"
                    role="progressbar"
                    aria-label="Tiến độ phiên luyện tập"
                    aria-valuemin={0}
                    aria-valuenow={answered}
                    aria-valuetext={`Đã gửi ${answered}/${total} câu`}
                    aria-valuemax={total}
                >
                    {Array.from({ length: segments }, (_, index) => (
                        <span
                            key={index}
                            aria-hidden="true"
                            className={cn(
                                'h-2 min-w-0 flex-1 rounded-full motion-safe:transition-colors',
                                index <
                                    Math.floor((answered / total) * segments)
                                    ? 'bg-primary'
                                    : index ===
                                        Math.floor(
                                            ((position - 1) / total) * segments,
                                        )
                                      ? 'from-primary/25 to-primary/50 bg-linear-to-r'
                                      : 'bg-primary/12',
                            )}
                        />
                    ))}
                </div>
                <p className="text-foreground mt-1.5 text-xs font-medium whitespace-nowrap tabular-nums">
                    Đã gửi {answered}/{total} câu
                </p>
            </div>
            <div className="col-start-2 row-start-1 flex flex-col items-end gap-1 justify-self-end sm:flex-row sm:items-center sm:gap-3 @min-[850px]/session:col-start-3">
                <span
                    aria-label="Thời gian đã luyện"
                    className="bg-primary/6 text-foreground inline-flex items-center gap-2 rounded-xl px-2.5 py-1 text-sm font-extrabold tabular-nums sm:h-11 sm:px-4 sm:text-base"
                >
                    <Clock3
                        aria-hidden="true"
                        className="text-primary size-4"
                    />
                    {formatElapsed(elapsed)}
                </span>
                {end}
            </div>
        </section>
    );
}

export function PracticeAnswerGuide() {
    return (
        <Popover.Root>
            <Popover.Trigger asChild>
                <Button
                    type="button"
                    variant="ghost"
                    className="text-primary hover:text-primary hover:bg-primary/6 h-10 rounded-xl! px-3 font-bold"
                >
                    <Info aria-hidden="true" className="size-4" />
                    Hướng dẫn trả lời
                </Button>
            </Popover.Trigger>
            <Popover.Portal>
                <Popover.Content
                    align="end"
                    sideOffset={6}
                    className="border-border bg-card z-50 w-64 max-w-[var(--radix-popover-content-available-width)] rounded-xl border p-3.5 text-sm leading-relaxed shadow-lg"
                >
                    Trả lời trực tiếp câu hỏi, giải thích lý do và nêu ví dụ khi
                    phù hợp. Bạn có thể sửa bản chép lời trước khi nộp.
                </Popover.Content>
            </Popover.Portal>
        </Popover.Root>
    );
}

const MAX_VOICE_SECONDS = 300;
const tools = [
    { label: 'In đậm', icon: Bold, prefix: '**', suffix: '**' },
    { label: 'In nghiêng', icon: Italic, prefix: '_', suffix: '_' },
    { label: 'Mã nội tuyến', icon: CodeXml, prefix: '`', suffix: '`' },
    { label: 'Danh sách gạch đầu dòng', icon: List, prefix: '- ' },
    { label: 'Danh sách đánh số', icon: ListOrdered, prefix: '1. ' },
    { label: 'Trích dẫn', icon: Quote, prefix: '> ' },
    { label: 'Liên kết', icon: Link2, prefix: '[', suffix: '](https://)' },
];

export function PracticeAnswerInput({
    answer,
    limit,
    disabled,
    onChange,
    onListeningChange,
}: {
    answer: string;
    limit: number;
    disabled: boolean;
    onChange: (answer: string) => void;
    onListeningChange: (listening: boolean) => void;
}) {
    const [mode, setMode] = useState<'text' | 'voice'>('text');
    const [voiceSeconds, setVoiceSeconds] = useState(0);
    const [paused, setPaused] = useState(false);
    const [pausedTranscript, setPausedTranscript] = useState('');
    const [startError, setStartError] = useState(false);
    const [hasStartedTake, setHasStartedTake] = useState(false);
    const recordedTime = useRef(0);
    const input = useRef<HTMLTextAreaElement>(null);
    const liveTranscript = useRef<HTMLDivElement>(null);
    const base = useRef('');
    const acceptTranscript = useRef(false);
    const capture = useAudioRecorder();
    const { supported, starting, listening, error, start, stop, abort } =
        useInterviewSpeechRecognition({
            language: 'vi-VN',
            onTranscript: (text) => {
                if (!acceptTranscript.current) return;
                onChange(
                    [base.current, text]
                        .filter(Boolean)
                        .join(' ')
                        .slice(0, limit),
                );
            },
        });
    const recording =
        capture.phase === 'recording' || (!capture.supported && listening);
    const opening =
        capture.phase === 'opening' || (!capture.supported && starting);
    const isPaused = capture.supported ? capture.phase === 'paused' : paused;
    const stopping = capture.phase === 'stopping';
    const voiceActive =
        opening || recording || isPaused || stopping || starting || listening;
    const stopCapture = capture.stop;
    const transcriptError =
        error ??
        (startError ? 'Không thể bắt đầu chép lời. Hãy thử ghi lại.' : null);
    const showRecordingControls = recording || isPaused || stopping;
    const compactTranscript = showRecordingControls;
    const showTranscript = voiceActive || hasStartedTake;
    const playback = capture.recording && !showRecordingControls;
    const waitingForRecording = !showRecordingControls && !playback;

    useEffect(
        () => onListeningChange(voiceActive),
        [voiceActive, onListeningChange],
    );
    useEffect(() => {
        const line = liveTranscript.current;
        if (voiceActive && !isPaused && line)
            line.scrollLeft = line.scrollWidth;
    }, [answer, isPaused, voiceActive]);
    useEffect(() => {
        if (!recording) return;
        const startedAt = performance.now();
        const update = () => {
            setVoiceSeconds((previous) =>
                Math.max(
                    previous,
                    Math.min(
                        Math.floor(
                            (recordedTime.current +
                                performance.now() -
                                startedAt) /
                                1000,
                        ),
                        MAX_VOICE_SECONDS,
                    ),
                ),
            );
        };
        const timer = window.setInterval(update, 250);
        return () => {
            window.clearInterval(timer);
            recordedTime.current += performance.now() - startedAt;
        };
    }, [recording]);
    useEffect(() => {
        if (!recording || voiceSeconds < MAX_VOICE_SECONDS) return;
        stopCapture();
        stop();
    }, [recording, voiceSeconds, stopCapture, stop]);
    useEffect(() => {
        if (
            capture.supported &&
            capture.phase === 'idle' &&
            (starting || listening)
        )
            stop();
    }, [capture.supported, capture.phase, starting, listening, stop]);

    async function startVoice() {
        if (!isPaused) {
            recordedTime.current = 0;
            setVoiceSeconds(0);
        }
        if (capture.supported) {
            const started = isPaused ? capture.resume() : await capture.start();
            if (!started) return;
            if (!isPaused && capture.recording) capture.deleteRecording();
        }
        setPaused(false);
        const replacesTake = !isPaused && hasStartedTake;
        setHasStartedTake(true);
        base.current = replacesTake ? '' : answer.trimEnd();
        if (replacesTake) onChange('');
        if (!supported) return;
        acceptTranscript.current = true;
        setStartError(false);
        try {
            start();
        } catch {
            acceptTranscript.current = false;
            setStartError(true);
        }
    }

    function insertMarkdown(prefix: string, suffix = '') {
        const textarea = input.current;
        if (!textarea) return;
        const { selectionStart: startAt, selectionEnd: endAt } = textarea;
        const lineStart =
            suffix || startAt === 0
                ? startAt
                : answer.lastIndexOf('\n', startAt - 1) + 1;
        const next =
            answer.slice(0, lineStart) +
            prefix +
            answer.slice(lineStart, endAt) +
            suffix +
            answer.slice(endAt);
        if (next.length > limit) return;
        onChange(next);
        requestAnimationFrame(() => {
            textarea.focus({ preventScroll: true });
            textarea.setSelectionRange(
                startAt + prefix.length,
                endAt + prefix.length,
            );
        });
    }

    return (
        <>
            <div className="mb-4 flex flex-col gap-3 @min-[720px]/session:flex-row @min-[720px]/session:items-center @min-[720px]/session:justify-between @min-[720px]/session:gap-6">
                <div className="flex min-w-0 items-start gap-3 sm:gap-4">
                    <span className="bg-primary/8 text-primary grid size-10 shrink-0 place-items-center rounded-xl sm:size-11">
                        {mode === 'voice' ? (
                            <Mic aria-hidden="true" className="size-5" />
                        ) : (
                            <Pencil aria-hidden="true" className="size-5" />
                        )}
                    </span>
                    <div className="min-w-0">
                        <h2
                            id="practice-answer-label"
                            className="text-foreground flex items-center gap-2 text-xl leading-tight font-extrabold tracking-tight sm:text-2xl"
                        >
                            Câu trả lời của bạn
                            <Info
                                aria-hidden="true"
                                className="text-muted-foreground/65 size-4 shrink-0"
                            />
                        </h2>
                        <p className="text-muted-foreground mt-1 text-sm leading-snug">
                            Nhập câu trả lời hoặc ghi âm. Bạn có thể nghe lại
                            bản ghi và sửa bản chép lời trước khi nộp.
                        </p>
                    </div>
                </div>

                <div
                    role="group"
                    aria-label="Cách trả lời"
                    className="bg-primary/5 relative isolate grid w-full shrink-0 grid-cols-2 rounded-full p-1 @min-[720px]/session:w-64"
                >
                    <span
                        aria-hidden="true"
                        className={cn(
                            'bg-primary/10 pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out',
                            mode === 'voice' && 'translate-x-full',
                        )}
                    />
                    {(
                        [
                            [
                                'text',
                                'Văn bản',
                                'Trả lời bằng văn bản',
                                FileText,
                            ],
                            [
                                'voice',
                                'Giọng nói',
                                'Trả lời bằng giọng nói',
                                Mic,
                            ],
                        ] as const
                    ).map(([value, label, accessibleLabel, Icon]) => (
                        <button
                            key={value}
                            type="button"
                            aria-label={accessibleLabel}
                            aria-pressed={mode === value}
                            disabled={disabled}
                            onClick={() => {
                                if (mode === value) return;
                                if (value === 'text') {
                                    acceptTranscript.current = false;
                                    abort();
                                    capture.stop();
                                    setPaused(false);
                                }
                                setMode(value);
                            }}
                            className="aria-pressed:text-primary text-foreground/80 hover:text-primary focus-visible:outline-primary relative flex min-h-9 min-w-0 items-center justify-center gap-2 rounded-full px-2 py-1.5 text-center text-sm leading-snug font-semibold focus-visible:outline-2 disabled:opacity-60 motion-safe:transition-colors"
                        >
                            <Icon
                                aria-hidden="true"
                                className="size-4 shrink-0 sm:size-[18px]"
                            />
                            {label}
                        </button>
                    ))}
                </div>
            </div>
            {mode === 'text' ? (
                <div className="border-primary/15 bg-background focus-within:border-primary/55 flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border">
                    <textarea
                        ref={input}
                        id="practice-answer"
                        value={answer}
                        maxLength={limit}
                        readOnly={disabled}
                        placeholder="Nhập câu trả lời của bạn tại đây…"
                        aria-labelledby="practice-answer-label"
                        aria-describedby="practice-answer-count"
                        onChange={(event) => onChange(event.target.value)}
                        className="placeholder:text-muted-foreground/85 min-h-44 w-full flex-1 resize-y bg-transparent p-4 text-base leading-7 outline-none @min-[950px]/session:min-h-48"
                    />
                    <div className="border-primary/12 bg-primary/3 flex flex-wrap items-center justify-between gap-1.5 border-t px-2.5 py-2">
                        <div
                            role="toolbar"
                            aria-label="Định dạng Markdown"
                            className="flex flex-wrap gap-0.5"
                        >
                            {tools.map(
                                ({ label, icon: Icon, prefix, suffix }) => (
                                    <Button
                                        key={label}
                                        type="button"
                                        variant="ghost"
                                        size="icon-sm"
                                        aria-label={label}
                                        title={label}
                                        disabled={disabled}
                                        onClick={() =>
                                            insertMarkdown(prefix, suffix)
                                        }
                                    >
                                        <Icon
                                            aria-hidden="true"
                                            className="size-4"
                                        />
                                    </Button>
                                ),
                            )}
                        </div>
                        <span
                            id="practice-answer-count"
                            className="text-muted-foreground px-1 text-xs tabular-nums"
                        >
                            {answer.length}/{limit} ký tự
                        </span>
                    </div>
                </div>
            ) : (
                <div
                    data-voice-answer
                    className="flex min-h-[17rem] flex-col gap-2"
                >
                    <div
                        className={cn(
                            'bg-primary/4 relative isolate flex min-h-[17rem] flex-1 flex-col items-center justify-center gap-3 rounded-2xl px-4 py-6 text-center sm:min-h-[18rem] sm:px-6',
                            isPaused &&
                                'bg-card ring-primary/10 gap-4 ring-1 ring-inset',
                            playback && 'min-h-0 bg-transparent p-0 sm:px-0',
                            waitingForRecording &&
                                'ring-primary/10 gap-4 ring-1 ring-inset',
                        )}
                    >
                        {waitingForRecording && (
                            <div
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-28 overflow-hidden rounded-b-2xl sm:h-36"
                            >
                                <span className="from-primary/8 to-primary/4 absolute inset-0 bg-linear-to-r via-transparent via-55% [clip-path:polygon(0_68%,4%_61%,8%_44%,12%_23%,16%_11%,20%_10%,24%_19%,28%_37%,32%_57%,36%_72%,40%_81%,44%_85%,48%_87%,52%_89%,56%_94%,60%_96%,64%_92%,68%_81%,72%_68%,76%_65%,80%_70%,84%_80%,88%_90%,92%_96%,96%_99%,100%_100%,0_100%)]" />
                                <span className="from-primary/6 to-primary/9 absolute inset-0 bg-linear-to-r via-transparent [clip-path:polygon(0_85%,4%_72%,8%_65%,12%_66%,16%_73%,20%_83%,24%_91%,28%_95%,32%_95%,36%_92%,40%_89%,44%_87%,48%_88%,52%_91%,56%_95%,60%_97%,64%_96%,68%_93%,72%_86%,76%_75%,80%_59%,84%_41%,88%_27%,92%_20%,96%_20%,100%_28%,100%_100%,0_100%)]" />
                            </div>
                        )}
                        {playback && capture.recording ? (
                            <AudioRecordingPlayer
                                key={capture.recording.url}
                                recording={capture.recording}
                                disabled={disabled || voiceActive}
                                restarting={opening}
                                microphoneError={capture.error}
                                onRecordAgain={() => void startVoice()}
                            />
                        ) : (
                            <>
                                <p
                                    className={cn(
                                        showRecordingControls
                                            ? 'inline-flex min-w-36 items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-bold sm:text-base'
                                            : 'text-base font-bold sm:text-xl',
                                        recording &&
                                            'bg-destructive/10 text-destructive',
                                        isPaused &&
                                            'bg-amber-500/12 text-amber-800 dark:text-amber-300',
                                        stopping &&
                                            'bg-primary/10 text-primary',
                                    )}
                                    role="status"
                                >
                                    {isPaused && (
                                        <Pause
                                            aria-hidden="true"
                                            className="size-4 fill-current"
                                        />
                                    )}
                                    {recording && (
                                        <span
                                            aria-hidden="true"
                                            className="bg-destructive size-2 rounded-full"
                                        />
                                    )}
                                    {recording
                                        ? capture.supported
                                            ? 'Đang ghi âm…'
                                            : 'Đang nhận dạng giọng nói…'
                                        : opening
                                          ? 'Đang chờ bật micro…'
                                          : stopping
                                            ? 'Đang hoàn tất bản ghi…'
                                            : isPaused
                                              ? 'Đã tạm dừng'
                                              : voiceSeconds ||
                                                  capture.recording
                                                ? 'Đã dừng ghi'
                                                : 'Nhấn để bắt đầu ghi âm câu trả lời'}
                                </p>
                                {showRecordingControls && (
                                    <div className="grid w-full max-w-3xl items-center gap-1 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-5">
                                        <div className="min-w-0">
                                            {capture.supported && (
                                                <AudioWaveform
                                                    wide
                                                    frozen={
                                                        isPaused || stopping
                                                    }
                                                    analyser={
                                                        recording
                                                            ? capture.analyser
                                                            : null
                                                    }
                                                />
                                            )}
                                        </div>
                                        <p className="text-muted-foreground sm:border-primary/15 text-base whitespace-nowrap tabular-nums sm:border-l sm:py-3 sm:pl-5">
                                            <strong className="text-foreground text-2xl">
                                                {formatElapsed(voiceSeconds)}
                                            </strong>{' '}
                                            / {formatElapsed(MAX_VOICE_SECONDS)}
                                        </p>
                                    </div>
                                )}
                                {waitingForRecording &&
                                    (capture.supported || supported) && (
                                        <div className="text-muted-foreground flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs font-medium">
                                            <span className="inline-flex items-center gap-1.5">
                                                <Clock3
                                                    aria-hidden="true"
                                                    className="size-4"
                                                />{' '}
                                                Tối đa 5 phút
                                            </span>
                                            {supported && (
                                                <span className="inline-flex items-center gap-1.5">
                                                    <AudioLines
                                                        aria-hidden="true"
                                                        className="size-4"
                                                    />{' '}
                                                    Tự động chuyển thành văn bản
                                                </span>
                                            )}
                                        </div>
                                    )}
                                {!supported && (
                                    <p className="text-muted-foreground text-sm">
                                        {capture.supported
                                            ? 'Trình duyệt chưa hỗ trợ chép lời tự động. Bạn có thể nghe lại và nhập nội dung để nộp.'
                                            : 'Trình duyệt này chưa hỗ trợ nhận dạng giọng nói. Hãy dùng chế độ văn bản.'}
                                    </p>
                                )}
                                {(capture.supported || supported) && (
                                    <>
                                        {capture.error && (
                                            <p
                                                role="alert"
                                                className="bg-destructive/8 text-destructive w-full rounded-lg px-3 py-2 text-sm"
                                            >
                                                {capture.error}
                                            </p>
                                        )}
                                        {showRecordingControls ? (
                                            <div
                                                className={cn(
                                                    'flex flex-wrap justify-center',
                                                    isPaused
                                                        ? 'gap-3'
                                                        : 'gap-5',
                                                )}
                                            >
                                                <Button
                                                    type="button"
                                                    size={
                                                        isPaused ? 'lg' : 'icon'
                                                    }
                                                    aria-label={
                                                        isPaused
                                                            ? 'Tiếp tục ghi'
                                                            : 'Tạm dừng'
                                                    }
                                                    title={
                                                        isPaused
                                                            ? 'Tiếp tục ghi'
                                                            : 'Tạm dừng'
                                                    }
                                                    className={cn(
                                                        'h-11 rounded-full!',
                                                        isPaused
                                                            ? 'gap-2 px-5 font-semibold'
                                                            : 'text-primary-foreground size-11 bg-[radial-gradient(ellipse_at_30%_15%,color-mix(in_oklab,var(--primary),white_28%),transparent_65%),linear-gradient(155deg,var(--primary),color-mix(in_oklab,var(--primary),#390080_18%))] shadow-[inset_0_1px_1px_#ffffff45,0_3px_8px_color-mix(in_oklab,var(--primary),transparent_72%)] hover:brightness-110',
                                                    )}
                                                    disabled={
                                                        disabled ||
                                                        stopping ||
                                                        (isPaused &&
                                                            (starting ||
                                                                listening))
                                                    }
                                                    onClick={() => {
                                                        if (isPaused) {
                                                            void startVoice();
                                                            return;
                                                        }
                                                        setPausedTranscript(
                                                            answer,
                                                        );
                                                        setPaused(true);
                                                        capture.pause();
                                                        stop();
                                                    }}
                                                >
                                                    {isPaused ? (
                                                        <>
                                                            <Mic
                                                                aria-hidden="true"
                                                                className="size-5"
                                                            />
                                                            Tiếp tục ghi
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Pause
                                                                aria-hidden="true"
                                                                className="size-5 fill-current"
                                                            />
                                                        </>
                                                    )}
                                                </Button>
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size={
                                                        isPaused ? 'lg' : 'icon'
                                                    }
                                                    aria-label={
                                                        isPaused
                                                            ? 'Kết thúc'
                                                            : 'Dừng ghi'
                                                    }
                                                    disabled={
                                                        disabled || stopping
                                                    }
                                                    className={cn(
                                                        'h-11 rounded-full! bg-transparent',
                                                        isPaused
                                                            ? 'border-destructive/60! text-destructive! hover:border-destructive! hover:bg-destructive/10! hover:text-destructive! focus-visible:ring-destructive/35 gap-2 px-5 font-semibold focus-visible:ring-2'
                                                            : 'border-primary/12! bg-card! text-foreground! hover:bg-primary/8! hover:text-foreground! focus-visible:ring-primary/30 size-11 shadow-sm focus-visible:ring-2',
                                                    )}
                                                    onClick={() => {
                                                        setPaused(false);
                                                        capture.stop();
                                                        stop();
                                                    }}
                                                >
                                                    <Square
                                                        aria-hidden="true"
                                                        className="size-4 fill-current"
                                                    />
                                                    {isPaused && 'Kết thúc'}
                                                </Button>
                                            </div>
                                        ) : (
                                            <div className="order-first mb-3 flex items-center gap-4 sm:gap-7">
                                                <AudioLines
                                                    aria-hidden="true"
                                                    className="text-primary/50 size-8 sm:size-10"
                                                />
                                                <Button
                                                    type="button"
                                                    size="icon"
                                                    className="ring-primary/10 from-primary/85 to-primary size-[4.5rem] rounded-full! bg-linear-to-b ring-[10px] hover:brightness-105 sm:size-20"
                                                    aria-label={
                                                        voiceSeconds
                                                            ? 'Ghi tiếp'
                                                            : 'Bắt đầu ghi'
                                                    }
                                                    disabled={
                                                        disabled || voiceActive
                                                    }
                                                    onClick={() =>
                                                        void startVoice()
                                                    }
                                                >
                                                    <Mic
                                                        className="size-7"
                                                        aria-hidden="true"
                                                    />
                                                </Button>
                                                <AudioLines
                                                    aria-hidden="true"
                                                    className="text-primary/35 size-8 sm:size-10"
                                                />
                                            </div>
                                        )}
                                    </>
                                )}
                            </>
                        )}
                    </div>
                    {showTranscript && (
                        <div
                            hidden={
                                !playback && waitingForRecording && voiceActive
                            }
                            className="min-w-0 pt-2.5 text-left"
                        >
                            {compactTranscript && (
                                <div className="space-y-2">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                                        <span className="flex items-center gap-2 font-bold">
                                            <Sparkles
                                                aria-hidden="true"
                                                className="text-primary size-4"
                                            />{' '}
                                            Bản chép lời (tự động)
                                        </span>
                                        <span
                                            className={cn(
                                                'text-muted-foreground text-xs',
                                                isPaused &&
                                                    'text-amber-800 dark:text-amber-300',
                                            )}
                                        >
                                            {isPaused
                                                ? 'Đã tạm dừng'
                                                : stopping
                                                  ? 'Đang hoàn tất'
                                                  : listening
                                                    ? 'Đang nhận dạng…'
                                                    : 'Đang chờ micro'}
                                        </span>
                                    </div>
                                    <div
                                        ref={liveTranscript}
                                        className="border-primary/15 bg-primary/3 flex min-h-12 min-w-0 items-center gap-1 overflow-hidden rounded-xl border px-3 py-2.5 text-sm whitespace-pre"
                                    >
                                        <span className="shrink-0">
                                            {(isPaused
                                                ? pausedTranscript
                                                : answer
                                            )
                                                .replace(/[\r\n]+/g, ' ')
                                                .trim() || 'Đang chờ lời nói…'}
                                        </span>
                                        {recording &&
                                            !isPaused &&
                                            listening && (
                                                <span
                                                    aria-hidden="true"
                                                    className="bg-primary h-4 w-0.5 shrink-0 rounded-full motion-safe:animate-pulse"
                                                />
                                            )}
                                    </div>
                                </div>
                            )}
                            {compactTranscript && transcriptError && (
                                <p
                                    role="alert"
                                    className="text-destructive text-sm"
                                >
                                    {transcriptError}
                                </p>
                            )}
                            <div
                                className={
                                    compactTranscript ? 'sr-only' : 'space-y-3'
                                }
                            >
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                                    <label
                                        htmlFor="practice-transcript"
                                        className={
                                            compactTranscript
                                                ? 'sr-only'
                                                : 'flex items-center gap-2 text-sm font-bold'
                                        }
                                    >
                                        {playback && (
                                            <Sparkles
                                                aria-hidden="true"
                                                className="text-primary size-4"
                                            />
                                        )}
                                        Bản chép lời
                                    </label>
                                    {playback &&
                                        !transcriptError &&
                                        answer.trim() && (
                                            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-300">
                                                <span
                                                    aria-hidden="true"
                                                    className="size-1.5 rounded-full bg-current"
                                                />
                                                Đã hoàn tất
                                            </span>
                                        )}
                                    <span
                                        id="practice-transcript-hint"
                                        className={
                                            playback || compactTranscript
                                                ? 'sr-only'
                                                : 'text-muted-foreground text-xs'
                                        }
                                    >
                                        {listening
                                            ? 'Tự cập nhật khi bạn nói'
                                            : 'Bạn có thể chỉnh sửa trước khi nộp'}
                                    </span>
                                    {!compactTranscript && (
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            className="text-primary hover:bg-primary/8 hover:text-primary ml-auto gap-2 rounded-lg! font-semibold"
                                            disabled={!answer.trim()}
                                            onClick={async () => {
                                                try {
                                                    await navigator.clipboard.writeText(
                                                        answer,
                                                    );
                                                    toast.success(
                                                        'Đã sao chép bản chép lời.',
                                                    );
                                                } catch {
                                                    toast.error(
                                                        'Không thể sao chép. Bạn có thể chọn và sao chép trực tiếp trong ô.',
                                                    );
                                                }
                                            }}
                                        >
                                            <Copy aria-hidden="true" />
                                            Sao chép
                                        </Button>
                                    )}
                                </div>
                                {transcriptError && !compactTranscript ? (
                                    <p
                                        role="alert"
                                        className="text-destructive text-sm leading-relaxed"
                                    >
                                        {transcriptError}
                                    </p>
                                ) : (
                                    capture.recording &&
                                    !voiceActive &&
                                    !answer.trim() && (
                                        <p
                                            role="status"
                                            className="text-muted-foreground text-sm leading-relaxed"
                                        >
                                            Chưa nhận được lời nói. Bạn có thể
                                            nghe lại bản ghi và nhập câu trả
                                            lời.
                                        </p>
                                    )
                                )}
                                <div className="border-primary/15 bg-primary/4 focus-within:border-primary/45 rounded-2xl border">
                                    <textarea
                                        id="practice-transcript"
                                        value={answer}
                                        rows={3}
                                        maxLength={limit}
                                        readOnly={disabled || voiceActive}
                                        tabIndex={
                                            compactTranscript ? -1 : undefined
                                        }
                                        aria-describedby="practice-transcript-hint"
                                        placeholder="Nội dung nhận dạng được sẽ xuất hiện ở đây…"
                                        onChange={(event) => {
                                            acceptTranscript.current = false;
                                            onChange(event.target.value);
                                        }}
                                        className={cn(
                                            'placeholder:text-muted-foreground/85 block w-full resize-y rounded-2xl bg-transparent px-4 py-3 text-base leading-6 outline-none',
                                            compactTranscript && 'sr-only',
                                        )}
                                    />
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </>
    );
}
