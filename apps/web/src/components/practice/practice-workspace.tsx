'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
    type QueryClient,
    useMutation,
    useQuery,
    useQueryClient,
} from '@tanstack/react-query';
import { toast } from 'sonner';
import {
    ArrowLeft,
    ArrowRight,
    BookOpen,
    CalendarDays,
    ChevronDown,
    Lightbulb,
    RotateCcw,
    Sparkles,
    Bookmark,
    ChartNoAxesColumnIncreasing,
    CircleCheck,
    Clock3,
    FileText,
    Layers,
    Play,
    Search,
    Send,
    Star,
    Trash2,
    TrendingUp,
    Volume2,
    VolumeX,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageBreadcrumb } from '@/components/common/page-breadcrumb';
import { AppPageHeader } from '@/components/layout/app-page-header';
import { ListPagination } from '@/components/ui/list-pagination';
import { MutationConfirmDialog } from '@/components/ui/mutation-confirm-dialog';
import { cn } from '@/lib/utils';
import { useInterviewSpeechSynthesis } from '@/hooks/interview/use-interview-speech';
import {
    useQuestion,
    useQuestionBookmarkMutation,
} from '@/hooks/question-bank';
import { questionBankKeys } from '@/hooks/question-bank/question-bank-keys';
import type { QuestionListParams } from '@/types/question-bank';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    CATEGORY_LABELS,
    DIFFICULTY_LABELS,
} from '@/components/question-bank/question-labels';
import {
    deletePracticeAttempts,
    getPracticeAttempt,
    getPracticeQuestion,
    getPracticeRound,
    getPracticeStats,
    listPracticeAttempts,
    retryPractice,
    submitPractice,
    type PracticeDeletion,
    type PracticeDetail,
    type PracticeHistoryFilters,
    type PracticeRoundParams,
    type PracticeRoundQuestion,
    type PracticeSubmission,
    type PracticeSummary,
} from '@/services/practice.service';
import { PracticeQuestionPicker } from './practice-question-picker';
import { PracticeRandomSetup } from './practice-random-setup';
import { PracticeMetrics, practiceSurface } from './practice-page-ui';
import {
    PracticeAnswerGuide,
    PracticeAnswerInput,
    PracticeSessionHeader,
    sessionSurface,
} from './practice-session-ui';

const ANSWER_LIMIT = 10_000;
const attemptKey = (id: string) => ['practice', 'attempt', id] as const;
export const practiceStatusLabels: Record<PracticeSummary['status'], string> = {
    DRAFT: 'Bản nháp',
    EVALUATING: 'Đang đánh giá',
    COMPLETED: 'Hoàn thành',
    FAILED: 'Đánh giá thất bại',
};
const panelClass = 'min-w-0 rounded-xl border bg-card p-5 sm:p-6';
const textClass = 'whitespace-pre-wrap [overflow-wrap:anywhere]';

export function PracticeWorkspace({
    questionId,
    attemptId,
    round = false,
    source,
    setup = false,
}: {
    questionId?: string;
    attemptId?: string;
    round?: boolean;
    source?: 'topics' | 'saved';
    setup?: boolean;
}) {
    const isIndexView = !questionId && !attemptId && !round;
    return (
        <main
            className={cn(
                '@container/session mx-auto w-full max-w-[1600px] p-4 sm:px-7',
                'has-[[data-practice-form]]:flex has-[[data-practice-form]]:min-h-[calc(100dvh-4rem)] has-[[data-practice-form]]:flex-col',
                setup
                    ? 'space-y-4 sm:space-y-4.5 sm:pt-3.5 sm:pb-5'
                    : 'space-y-5 sm:py-7',
                isIndexView &&
                    'rounded-3xl bg-[radial-gradient(ellipse_at_86%_4%,color-mix(in_srgb,var(--color-primary)_8%,transparent),transparent_55%)]',
            )}
        >
            {setup || source ? null : !attemptId ? (
                <PracticeBreadcrumb
                    section={
                        isIndexView ? 'Lịch sử luyện tập' : 'Phiên luyện tập'
                    }
                />
            ) : (
                <header className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
                    <PracticeBreadcrumb section="Kết quả" />
                    <nav
                        aria-label="Điều hướng luyện tập"
                        className="flex flex-wrap items-center gap-2"
                    >
                        <Button
                            asChild
                            variant="ghost"
                            size="sm"
                            className="rounded-lg!"
                        >
                            <Link href="/questions">
                                <BookOpen aria-hidden="true" /> Ngân hàng câu
                                hỏi
                            </Link>
                        </Button>
                        <Button
                            asChild
                            variant="secondary"
                            size="sm"
                            className="bg-primary/8 text-primary rounded-lg!"
                        >
                            <Link href="/practice?view=history">
                                <Clock3 aria-hidden="true" /> Lịch sử luyện tập
                            </Link>
                        </Button>
                    </nav>
                </header>
            )}
            {setup ? (
                <PracticeRandom />
            ) : source ? (
                <PracticeSource source={source} />
            ) : round ? (
                <PracticeRound />
            ) : attemptId ? (
                <PracticeResult id={attemptId} />
            ) : questionId ? (
                <PracticeForm id={questionId} />
            ) : (
                <PracticeHistory />
            )}
        </main>
    );
}

function PracticeBreadcrumb({ section }: { section: string }) {
    return (
        <PageBreadcrumb
            items={[
                { label: 'Practice', href: '/practice' },
                { label: section },
            ]}
        />
    );
}

type PracticeDraft = { answer: string; request?: PracticeSubmission };
const emptyDraft: PracticeDraft = { answer: '' };

function PracticeRandom() {
    const [params, setParams] = useState<PracticeRoundParams>();
    return (
        <>
            <PracticeBreadcrumb
                section={params ? 'Phiên luyện tập' : 'Luyện tập ngẫu nhiên'}
            />
            {params ? (
                <PracticeRound
                    params={params}
                    onChooseAgain={() => setParams(undefined)}
                    chooseAgainLabel="Đổi thiết lập"
                />
            ) : (
                <PracticeRandomSetup
                    onStart={(next) => setParams((current) => current ?? next)}
                />
            )}
        </>
    );
}

function PracticeSource({ source }: { source: 'topics' | 'saved' }) {
    const [selection, setSelection] = useState<{
        params: PracticeRoundParams;
        label?: string;
    } | null>(null);
    const label = source === 'saved' ? 'Câu hỏi đã lưu' : 'Theo chủ đề';
    return (
        <>
            <PracticeBreadcrumb
                section={selection ? 'Phiên luyện tập' : label}
            />
            {selection ? (
                <PracticeRound
                    params={selection.params}
                    title={selection.label || label}
                    onChooseAgain={() => setSelection(null)}
                />
            ) : (
                <PracticeQuestionPicker
                    source={source}
                    onStart={(params, label) =>
                        setSelection((current) => current ?? { params, label })
                    }
                />
            )}
        </>
    );
}

function PracticeRound({
    params,
    title = 'Luyện tập ngẫu nhiên',
    onChooseAgain,
    chooseAgainLabel = 'Chọn câu hỏi khác',
}: {
    params?: PracticeRoundParams;
    title?: string;
    onChooseAgain?: () => void;
    chooseAgainLabel?: string;
}) {
    const questions = useQuery({
        queryKey: ['practice', 'round', params],
        queryFn: () => getPracticeRound(params),
        staleTime: Infinity,
        gcTime: 0,
        retry: false,
        refetchOnMount: 'always',
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
    });
    if (
        questions.isPending ||
        (questions.isFetching && !questions.isFetchedAfterMount)
    )
        return <PracticeLoading label="Đang chọn câu hỏi…" />;
    if (questions.isError)
        return (
            <div className="space-y-3">
                <LoadError retry={() => void questions.refetch()} />
                {onChooseAgain && (
                    <Button variant="outline" onClick={onChooseAgain}>
                        {chooseAgainLabel}
                    </Button>
                )}
            </div>
        );
    if (!questions.data.items.length)
        return (
            <section className={panelClass}>
                <h2 className="text-lg font-bold">
                    Chưa có câu hỏi để luyện tập
                </h2>
                <p className="text-muted-foreground mt-1 text-sm">
                    Hãy thử đổi điều kiện hoặc chọn chủ đề khác.
                </p>
                {onChooseAgain && (
                    <Button
                        variant="outline"
                        onClick={onChooseAgain}
                        className="mt-3"
                    >
                        {chooseAgainLabel}
                    </Button>
                )}
            </section>
        );
    return (
        <PracticeRoundQuestions
            questions={questions.data.items}
            title={title}
            requestedSize={params?.size}
        />
    );
}

function PracticeRoundQuestions({
    questions,
    title,
    requestedSize,
}: {
    questions: PracticeRoundQuestion[];
    title: string;
    requestedSize?: number;
}) {
    const [startedAt] = useState(() => Date.now());
    const [screen, setScreen] = useState<{
        index: number;
        savedResult?: boolean;
    } | null>({ index: 0 });
    const [progress, setProgress] = useState<
        Record<string, { draft?: PracticeDraft; attemptId?: string }>
    >({});
    const [submitting, setSubmitting] = useState(false);
    const [capturing, setCapturing] = useState(false);
    const [confirmEnd, setConfirmEnd] = useState(false);
    const heading = useRef<HTMLHeadingElement>(null);
    const shouldFocusHeading = useRef(false);
    useEffect(() => {
        if (!shouldFocusHeading.current) return;
        shouldFocusHeading.current = false;
        heading.current?.focus({ preventScroll: true });
    }, [screen]);
    const submitted = questions.filter(({ id }) => progress[id]?.attemptId);
    const hasDraft = Object.values(progress).some(
        ({ draft }) => !!draft?.answer.trim(),
    );
    const unfinished = submitted.length < questions.length || hasDraft;
    useUnsavedAnswerWarning(
        screen !== null && (unfinished || capturing || submitting),
    );
    const current = screen === null ? undefined : questions[screen.index];
    const entry = current && progress[current.id];
    const attemptId =
        entry && (screen?.savedResult || !entry.draft)
            ? entry.attemptId
            : undefined;

    function select(index: number | null, savedResult = false) {
        shouldFocusHeading.current = true;
        setScreen(index === null ? null : { index, savedResult });
    }

    function nextQuestion() {
        const next = questions.findIndex(
            ({ id }, index) =>
                index > (screen?.index ?? -1) && !progress[id]?.attemptId,
        );
        const first =
            next < 0
                ? questions.findIndex(({ id }) => !progress[id]?.attemptId)
                : next;
        select(first < 0 ? null : first);
    }

    function saveDraft(id: string, draft: PracticeDraft) {
        setProgress((previous) => ({
            ...previous,
            [id]: { ...previous[id], draft },
        }));
    }

    return (
        <div className="flex flex-1 flex-col space-y-4">
            {screen && requestedSize && questions.length < requestedSize && (
                <p
                    role="status"
                    className="bg-primary/8 text-primary rounded-lg px-4 py-2.5 text-sm font-semibold"
                >
                    Có {questions.length} câu phù hợp trong số {requestedSize}{' '}
                    câu đã chọn.
                </p>
            )}
            {screen ? (
                <PracticeSessionHeader
                    subtitle={current ? `${title} · ${current.topic}` : title}
                    position={screen.index + 1}
                    total={questions.length}
                    answered={submitted.length}
                    startedAt={startedAt}
                    timerRunning={!submitting && !attemptId}
                    focusRef={heading}
                    end={
                        <Button
                            type="button"
                            variant="outline"
                            className="border-primary/55! h-8 rounded-xl! px-2.5 text-xs font-bold sm:h-11 sm:px-6 sm:text-sm"
                            disabled={submitting || capturing}
                            onClick={() =>
                                unfinished ? setConfirmEnd(true) : select(null)
                            }
                        >
                            Kết thúc phiên
                        </Button>
                    }
                    picker={
                        <details className="relative">
                            <summary className="text-muted-foreground hover:text-primary focus-visible:outline-primary cursor-pointer rounded-md px-1 text-sm font-semibold">
                                Danh sách câu{' '}
                            </summary>
                            <ol className="border-border bg-card absolute right-0 z-20 mt-2 max-h-72 w-[min(18rem,75vw)] space-y-1 overflow-y-auto rounded-xl border p-1.5 shadow-lg">
                                {questions.map((question, index) => (
                                    <li key={question.id}>
                                        <button
                                            type="button"
                                            disabled={submitting || capturing}
                                            aria-current={
                                                index === screen.index
                                                    ? 'step'
                                                    : undefined
                                            }
                                            onClick={(event) => {
                                                const details =
                                                    event.currentTarget.closest(
                                                        'details',
                                                    );
                                                if (details)
                                                    details.open = false;
                                                select(index);
                                            }}
                                            className="hover:bg-background aria-[current=step]:bg-primary/10 aria-[current=step]:text-primary focus-visible:outline-primary flex w-full items-start gap-3 rounded-md px-3 py-2 text-left text-sm focus-visible:outline-2 disabled:opacity-60"
                                        >
                                            <span
                                                aria-hidden="true"
                                                className="shrink-0 font-bold tabular-nums"
                                            >
                                                {index + 1}
                                            </span>
                                            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                                                <span className="line-clamp-2">
                                                    {question.content}
                                                </span>
                                                <span className="text-muted-foreground text-xs">
                                                    {question.topic}
                                                    {progress[question.id]
                                                        ?.attemptId
                                                        ? ' · Đã gửi'
                                                        : progress[
                                                                question.id
                                                            ]?.draft?.answer.trim()
                                                          ? ' · Bản nháp'
                                                          : ''}
                                                </span>
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ol>
                        </details>
                    }
                />
            ) : (
                <section className={panelClass}>
                    <h2
                        ref={heading}
                        tabIndex={-1}
                        className="text-xl font-bold"
                    >
                        Tổng kết buổi luyện tập
                    </h2>
                    <div className="mt-4 space-y-3">
                        <p className="text-muted-foreground text-sm">
                            Đã gửi {submitted.length}/{questions.length} câu.
                        </p>
                        {submitted.map((question) => (
                            <div
                                key={question.id}
                                className="border-border flex flex-wrap items-center justify-between gap-2 border-t pt-3"
                            >
                                <p className="min-w-0 flex-1 basis-48 text-sm font-semibold [overflow-wrap:anywhere]">
                                    {question.content}
                                </p>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                        select(
                                            questions.indexOf(question),
                                            true,
                                        )
                                    }
                                >
                                    Xem kết quả
                                </Button>
                            </div>
                        ))}
                        <div className="flex flex-wrap gap-2">
                            {submitted.length < questions.length && (
                                <Button type="button" onClick={nextQuestion}>
                                    Tiếp tục luyện tập
                                </Button>
                            )}
                            <Button
                                asChild
                                variant={
                                    submitted.length < questions.length
                                        ? 'outline'
                                        : 'default'
                                }
                            >
                                <Link href="/practice">Về tổng quan</Link>
                            </Button>
                        </div>
                    </div>
                </section>
            )}
            {current &&
                (attemptId ? (
                    <PracticeResult
                        key={attemptId}
                        id={attemptId}
                        roundActions={{
                            position: (screen?.index ?? 0) + 1,
                            total: questions.length,
                            previous:
                                screen && screen.index > 0
                                    ? () => select(screen.index - 1)
                                    : undefined,
                            nextLabel: screen?.savedResult
                                ? 'Về tổng kết'
                                : submitted.length === questions.length
                                  ? 'Xem tổng kết'
                                  : 'Câu tiếp theo',
                            next: screen?.savedResult
                                ? () => select(null)
                                : nextQuestion,
                            practiceAgain: () => {
                                saveDraft(
                                    current.id,
                                    entry?.draft ?? emptyDraft,
                                );
                                if (screen) select(screen.index);
                            },
                        }}
                    />
                ) : (
                    <PracticeForm
                        key={current.id}
                        id={current.id}
                        roundForm={{
                            draft: entry?.draft ?? emptyDraft,
                            saveDraft: (draft) => saveDraft(current.id, draft),
                            setSubmitting,
                            setCapturing,
                            previous:
                                screen && screen.index > 0
                                    ? () => select(screen.index - 1)
                                    : undefined,
                            onSubmitted: (attempt) => {
                                setProgress((previous) => ({
                                    ...previous,
                                    [current.id]: { attemptId: attempt.id },
                                }));
                                heading.current?.focus();
                            },
                        }}
                    />
                ))}
            <MutationConfirmDialog
                open={confirmEnd}
                title="Kết thúc phiên luyện tập?"
                description="Các câu đã nộp vẫn được lưu. Bạn có thể quay lại câu chưa nộp từ màn hình tổng kết trước khi rời phiên."
                confirmLabel="Xem tổng kết"
                pendingLabel="Đang kết thúc…"
                pending={false}
                onOpenChange={setConfirmEnd}
                onConfirm={async () => {
                    setConfirmEnd(false);
                    select(null);
                }}
            />
        </div>
    );
}

function refreshPracticeProgress(cache: QueryClient) {
    void cache.invalidateQueries({ queryKey: ['skill-progress'] });
    return Promise.all(
        ['history', 'stats', 'saved-summary'].map((key) =>
            cache.invalidateQueries({ queryKey: ['practice', key] }),
        ),
    );
}

function refreshPracticeSelection(cache: QueryClient) {
    return Promise.all([
        cache.invalidateQueries({
            queryKey: ['practice', 'round'],
            refetchType: 'none',
        }),
        cache.invalidateQueries({
            queryKey: questionBankKeys.lists(),
            predicate: ({ queryKey }) => {
                const params = queryKey[2] as QuestionListParams | undefined;
                return (
                    params?.bookmarked === true ||
                    params?.practiced !== undefined
                );
            },
        }),
    ]);
}

function useAttemptCache() {
    const cache = useQueryClient();
    return (attempt: PracticeDetail) => {
        cache.setQueryData(attemptKey(attempt.id), attempt);
        void refreshPracticeProgress(cache);
        void refreshPracticeSelection(cache);
    };
}

function PracticeForm({
    id,
    roundForm,
}: {
    id: string;
    roundForm?: {
        draft: PracticeDraft;
        saveDraft: (draft: PracticeDraft) => void;
        setSubmitting: (pending: boolean) => void;
        setCapturing: (active: boolean) => void;
        previous?: () => void;
        onSubmitted: (attempt: PracticeDetail) => void;
    };
}) {
    const router = useRouter();
    const cacheAttempt = useAttemptCache();
    const [startedAt] = useState(() => Date.now());
    const speech = useInterviewSpeechSynthesis();
    const [listening, setListening] = useState(false);
    const reportCapture = roundForm?.setCapturing;
    const handleListening = useCallback(
        (active: boolean) => {
            setListening(active);
            reportCapture?.(active);
        },
        [reportCapture],
    );
    const [localDraft, setLocalDraft] = useState(emptyDraft);
    const draft = roundForm?.draft ?? localDraft;
    const saveDraft = roundForm?.saveDraft ?? setLocalDraft;
    const { answer } = draft;
    const submitting = useRef(false);
    const question = useQuery({
        queryKey: ['practice', 'question', id],
        queryFn: () => getPracticeQuestion(id),
        staleTime: Infinity,
    });
    const submit = useMutation({
        mutationFn: submitPractice,
        retry: false,
        onSuccess: (attempt) => {
            cacheAttempt(attempt);
            if (roundForm) {
                roundForm.onSubmitted(attempt);
            } else {
                saveDraft(emptyDraft);
                router.replace(`/practice?attempt=${attempt.id}`);
            }
        },
        onSettled: () => {
            submitting.current = false;
            roundForm?.setSubmitting(false);
        },
    });

    useUnsavedAnswerWarning(
        !roundForm && (listening || !!answer.trim()) && !submit.isSuccess,
    );

    if (question.isPending) return <p role="status">Đang tải câu hỏi…</p>;
    if (question.isError)
        return <LoadError retry={() => void question.refetch()} />;
    const data = question.data;
    return (
        <>
            {!roundForm && (
                <PracticeSessionHeader
                    subtitle={data.topic}
                    position={1}
                    total={1}
                    startedAt={startedAt}
                    timerRunning={!submit.isPending && !submit.isSuccess}
                    end={
                        <Button
                            asChild
                            variant="outline"
                            className="border-primary/55! h-8 rounded-xl! px-2.5 text-xs font-bold sm:h-11 sm:px-6 sm:text-sm"
                        >
                            <Link href="/practice">Kết thúc phiên</Link>
                        </Button>
                    }
                />
            )}
            <form
                data-practice-form
                className="flex flex-1 flex-col space-y-4 sm:space-y-5"
                onSubmit={(event) => {
                    event.preventDefault();
                    const value = answer.trim();
                    if (
                        !value ||
                        value.length > ANSWER_LIMIT ||
                        listening ||
                        submitting.current ||
                        submit.isSuccess ||
                        question.isFetching
                    )
                        return;
                    const previous = draft.request;
                    const same =
                        previous &&
                        previous.answer === value &&
                        previous.contentVersion === data.contentVersion &&
                        previous.rubricVersion === data.rubricVersion;
                    const input = same
                        ? previous
                        : {
                              attemptId: crypto.randomUUID(),
                              questionId: id,
                              answer: value,
                              contentVersion: data.contentVersion,
                              rubricVersion: data.rubricVersion,
                          };
                    saveDraft({ ...draft, request: input });
                    submitting.current = true;
                    roundForm?.setSubmitting(true);
                    submit.mutate(input);
                }}
            >
                <div className="grid min-w-0 flex-1 grid-rows-[auto_1fr] gap-4">
                    <section
                        className={cn(sessionSurface, 'p-4 sm:px-8 sm:py-4')}
                    >
                        <div className="mb-3.5 flex flex-wrap gap-2 text-xs font-bold sm:text-sm">
                            <span className="bg-primary/10 text-primary inline-flex items-center gap-2 rounded-full px-3 py-1.5">
                                <Layers aria-hidden="true" className="size-4" />
                                {CATEGORY_LABELS[data.category]}
                            </span>
                            <span className="bg-primary/6 rounded-full px-3 py-1.5 [overflow-wrap:anywhere]">
                                {data.topic}
                            </span>
                            <span
                                className={cn(
                                    'inline-flex items-center gap-2 rounded-full px-3 py-1.5',
                                    data.difficulty === 'HARD'
                                        ? 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300'
                                        : data.difficulty === 'MEDIUM'
                                          ? 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                          : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
                                )}
                            >
                                <ChartNoAxesColumnIncreasing
                                    aria-hidden="true"
                                    className="size-4"
                                />
                                {DIFFICULTY_LABELS[data.difficulty]}
                            </span>
                        </div>
                        <div className="flex flex-wrap items-start gap-2.5">
                            <h2
                                className={cn(
                                    'min-w-0 flex-1 basis-48 text-lg leading-snug font-extrabold tracking-tight [overflow-wrap:anywhere] sm:text-[22px]',
                                    textClass,
                                )}
                            >
                                {data.content}
                            </h2>
                        </div>
                        <div className="mt-3.5 flex flex-wrap items-center gap-2 sm:gap-3">
                            {typeof window !== 'undefined' &&
                                'speechSynthesis' in window && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        className="border-primary/35! hover:bg-primary/6 h-10 rounded-xl! bg-transparent px-3.5 font-bold focus-visible:ring-2"
                                        onClick={() =>
                                            speech.speaking
                                                ? speech.stop()
                                                : speech.speak(data.content)
                                        }
                                    >
                                        {speech.speaking ? (
                                            <VolumeX aria-hidden="true" />
                                        ) : (
                                            <Volume2 aria-hidden="true" />
                                        )}
                                        {speech.speaking
                                            ? 'Dừng đọc'
                                            : 'Nghe câu hỏi'}
                                    </Button>
                                )}
                            <PracticeBookmarkButton id={id} />
                            <div className="sm:ml-auto">
                                <PracticeAnswerGuide />
                            </div>
                        </div>
                        {speech.error && (
                            <p
                                role="alert"
                                className="text-destructive mt-2 text-sm"
                            >
                                {speech.error}
                            </p>
                        )}
                        {data.context && (
                            <div className="border-primary/12 mt-5 border-t pt-4">
                                <h3 className="mb-2 text-base font-extrabold">
                                    Bối cảnh
                                </h3>
                                <p
                                    className={cn(
                                        'text-muted-foreground leading-relaxed',
                                        textClass,
                                    )}
                                >
                                    {data.context}
                                </p>
                            </div>
                        )}
                    </section>
                    <section
                        className={cn(
                            sessionSurface,
                            'relative flex flex-col p-4 has-[[data-voice-answer]]:self-start sm:p-5',
                        )}
                    >
                        <div
                            inert={submit.isPending}
                            className={cn(
                                'flex flex-1 flex-col',
                                submit.isPending && 'opacity-20 blur-sm',
                            )}
                        >
                            <PracticeAnswerInput
                                answer={answer}
                                limit={ANSWER_LIMIT}
                                disabled={submit.isPending || submit.isSuccess}
                                onChange={(value) =>
                                    saveDraft({ ...draft, answer: value })
                                }
                                onListeningChange={handleListening}
                            />
                            <footer className="mt-auto flex flex-wrap items-center justify-end gap-2.5 pt-4">
                                {roundForm && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        className="border-primary/55! mr-auto h-11 rounded-xl! bg-transparent px-4 font-semibold focus-visible:ring-2 sm:px-5"
                                        disabled={
                                            !roundForm.previous ||
                                            listening ||
                                            submit.isPending
                                        }
                                        onClick={roundForm.previous}
                                    >
                                        <ArrowLeft aria-hidden="true" />
                                        Câu trước
                                    </Button>
                                )}
                                <Button
                                    type="submit"
                                    className="from-primary/85 to-primary h-11 rounded-xl! bg-linear-to-r px-4 font-semibold hover:brightness-105 sm:px-5"
                                    disabled={
                                        !answer.trim() ||
                                        listening ||
                                        submit.isPending ||
                                        submit.isSuccess ||
                                        question.isFetching
                                    }
                                >
                                    <Send aria-hidden="true" />
                                    Nộp câu trả lời
                                </Button>
                            </footer>
                        </div>
                        {submit.isPending && (
                            <div className="bg-background/70 absolute inset-0 grid place-items-center rounded-[inherit]">
                                <EvaluationStatus submitting />
                            </div>
                        )}
                        {submit.isError && (
                            <div role="alert" className="space-y-2">
                                <p>{submit.error.message}</p>
                                <Button
                                    type="button"
                                    variant="outline"
                                    disabled={question.isFetching}
                                    onClick={() => void question.refetch()}
                                >
                                    Tải lại câu hỏi
                                </Button>
                            </div>
                        )}
                    </section>
                </div>
            </form>
        </>
    );
}

function EvaluationStatus({ submitting = false }: { submitting?: boolean }) {
    return (
        <div
            role="status"
            className="flex min-h-44 flex-col items-center justify-center gap-3 px-5 py-8 text-center"
        >
            <span
                aria-hidden="true"
                className="border-primary/20 border-t-primary size-7 rounded-full border-2 motion-safe:animate-spin"
            />
            <p className="text-lg font-extrabold">
                {submitting
                    ? 'Đang gửi câu trả lời…'
                    : 'Đang đánh giá câu trả lời…'}
            </p>
            {!submitting && (
                <p className="text-muted-foreground text-sm">
                    Câu trả lời đã được lưu. Kết quả sẽ tự cập nhật khi đánh giá
                    hoàn tất.
                </p>
            )}
        </div>
    );
}

function PracticeBookmarkButton({ id }: { id: string }) {
    const question = useQuestion(id);
    const bookmark = useQuestionBookmarkMutation();
    const saved = question.data?.isBookmarked ?? false;
    return (
        <Button
            type="button"
            variant="outline"
            aria-pressed={saved}
            className="border-border! text-foreground aria-pressed:bg-primary/10 h-10 rounded-xl! bg-transparent px-3.5 font-bold focus-visible:ring-2"
            disabled={!question.data || bookmark.pendingQuestionIds.has(id)}
            onClick={() =>
                bookmark.mutate(
                    { questionId: id, isBookmarked: saved },
                    {
                        onError: () =>
                            toast.error(
                                'Không thể cập nhật câu hỏi đã lưu. Vui lòng thử lại.',
                            ),
                    },
                )
            }
        >
            <Bookmark
                aria-hidden="true"
                className={cn(saved && 'fill-current')}
            />
            {saved ? 'Đã lưu' : 'Lưu câu hỏi'}
        </Button>
    );
}

function useUnsavedAnswerWarning(enabled: boolean) {
    useEffect(() => {
        if (!enabled) return;
        const warn = (event: BeforeUnloadEvent) => {
            event.preventDefault();
            event.returnValue = '';
        };
        const confirmNavigation = (event: MouseEvent) => {
            if (
                event.defaultPrevented ||
                event.button !== 0 ||
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.altKey
            )
                return;
            const link =
                event.target instanceof Element
                    ? event.target.closest('a[href]')
                    : null;
            if (
                link instanceof HTMLAnchorElement &&
                link.target !== '_blank' &&
                link.href !== location.href &&
                !window.confirm(
                    'Câu trả lời chưa được lưu. Bạn có muốn rời trang?',
                )
            ) {
                event.preventDefault();
            }
        };
        window.addEventListener('beforeunload', warn);
        document.addEventListener('click', confirmNavigation, true);
        return () => {
            window.removeEventListener('beforeunload', warn);
            document.removeEventListener('click', confirmNavigation, true);
        };
    }, [enabled]);
}

const resultGrid = 'grid min-w-0 gap-4 md:grid-cols-2';
const resultCard =
    'min-w-0 rounded-xl border border-border/70 bg-card p-4 sm:p-5';
const resultProse =
    'text-foreground/85 mt-2 text-sm leading-7 whitespace-pre-wrap [overflow-wrap:anywhere]';

function PracticeLoading({
    result = false,
    label,
}: {
    result?: boolean;
    label?: string;
}) {
    return (
        <div role="status" aria-busy="true" className="space-y-4">
            <span className="sr-only">
                {label ?? (result ? 'Đang tải kết quả…' : 'Đang tải lịch sử…')}
            </span>
            <div
                aria-hidden="true"
                className={cn(practiceSurface, 'space-y-3 p-5 sm:p-6')}
            >
                <div className="bg-muted h-5 w-32 rounded motion-safe:animate-pulse" />
                <div className="bg-primary/10 h-8 w-3/4 rounded motion-safe:animate-pulse" />
                <div className="bg-muted h-4 w-1/2 rounded motion-safe:animate-pulse" />
            </div>
            {result && (
                <div aria-hidden="true" className={resultGrid}>
                    {[0, 1].map((item) => (
                        <div key={item} className={cn(resultCard, 'space-y-3')}>
                            <div className="bg-primary/10 h-5 w-36 rounded motion-safe:animate-pulse" />
                            <div className="bg-muted h-4 w-full rounded motion-safe:animate-pulse" />
                            <div className="bg-muted h-4 w-2/3 rounded motion-safe:animate-pulse" />
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

function PracticeResult({
    id,
    roundActions,
}: {
    id: string;
    roundActions?: {
        position: number;
        total: number;
        previous?: () => void;
        nextLabel: string;
        next: () => void;
        practiceAgain: () => void;
    };
}) {
    const cacheAttempt = useAttemptCache();
    const cache = useQueryClient();
    const result = useQuery({
        queryKey: attemptKey(id),
        queryFn: () => getPracticeAttempt(id),
        refetchInterval: ({ state }) =>
            state.data?.status === 'EVALUATING' ? 2500 : false,
    });
    const retry = useMutation({
        mutationFn: () => retryPractice(id),
        retry: false,
        onSuccess: cacheAttempt,
    });
    const status = result.data?.status;
    const previous = useRef<{ id: string; status: typeof status }>(null);
    useEffect(() => {
        if (!status) return;
        const last = previous.current;
        previous.current = { id, status };
        if (
            last?.id === id &&
            last.status === 'EVALUATING' &&
            status !== 'EVALUATING'
        ) {
            void refreshPracticeProgress(cache);
            void refreshPracticeSelection(cache);
        }
    }, [cache, id, status]);
    if (result.isPending) return <PracticeLoading result />;
    if (result.isError)
        return <LoadError retry={() => void result.refetch()} />;
    const attempt = result.data;
    const completed = attempt.status === 'COMPLETED';
    const feedback = completed ? attempt.feedback : null;
    const hasScore = completed && attempt.score !== null;
    return (
        <section className={'min-w-0 space-y-3.5'}>
            <AppPageHeader
                eyebrow="Kết quả đánh giá"
                title="Kết quả luyện tập"
                titleAs={roundActions ? 'h2' : 'h1'}
                description="Xem lại câu trả lời, phản hồi từ AI và những điểm cần cải thiện."
                className="from-primary/7 to-primary/14 min-h-36 justify-center rounded-[22px] bg-linear-to-r px-5 py-5 sm:px-8 lg:items-center lg:justify-start @min-[680px]/session:min-h-48 @min-[1050px]/session:px-11"
                contentClassName="w-full @min-[680px]/session:max-w-[53%]"
                decoration={
                    <Image
                        src="/images/practice/practice-result-illustration.png"
                        alt=""
                        width={1774}
                        height={887}
                        sizes="(min-width: 1200px) 520px, 45vw"
                        className="pointer-events-none absolute right-2 -bottom-3 hidden h-auto max-h-[110%] w-[46%] max-w-[560px] object-contain object-right-bottom select-none [clip-path:inset(0_0_0.75rem)] sm:right-5 @min-[680px]/session:block"
                    />
                }
            />
            <div
                className={cn(
                    'grid min-w-0 gap-3',
                    hasScore && attempt.question
                        ? '@min-[800px]/session:grid-cols-[minmax(0,1fr)_minmax(8rem,15%)_minmax(10rem,21%)]'
                        : (hasScore || attempt.question) &&
                              '@min-[680px]/session:grid-cols-[minmax(0,1fr)_minmax(10rem,24%)]',
                )}
            >
                <section className={cn(resultCard, 'bg-primary/3')}>
                    {attempt.question?.topic && (
                        <span className="bg-primary/10 text-primary rounded-md px-2.5 py-1 text-xs font-semibold">
                            {attempt.question.topic}
                        </span>
                    )}
                    {!completed && (
                        <p
                            role="status"
                            className="text-muted-foreground mt-2 text-sm font-semibold"
                        >
                            {retry.isPending
                                ? 'Đang đánh giá lại…'
                                : practiceStatusLabels[attempt.status]}
                        </p>
                    )}
                    <h3
                        className={cn(
                            'mt-2 flex gap-2.5 text-base leading-snug font-bold sm:text-lg',
                            textClass,
                        )}
                    >
                        {roundActions && (
                            <span className="text-primary shrink-0">
                                Q.{roundActions.position}
                            </span>
                        )}
                        <span>
                            {attempt.question?.content ?? 'Lượt luyện tập'}
                        </span>
                    </h3>
                    {attempt.context && (
                        <p className={resultProse}>{attempt.context}</p>
                    )}
                </section>
                {hasScore && (
                    <section className="border-primary/12 bg-card/70 flex flex-col justify-center rounded-2xl border p-3">
                        <h3 className="flex items-center justify-center gap-2 text-sm font-semibold">
                            <Sparkles
                                aria-hidden="true"
                                className="text-primary size-5"
                            />{' '}
                            Điểm đánh giá
                        </h3>
                        <p className="text-primary bg-primary/9 mt-2 rounded-xl py-3 text-center text-3xl leading-none font-extrabold tabular-nums sm:text-4xl">
                            {attempt.score} / 10
                        </p>
                    </section>
                )}
                {attempt.question && (
                    <aside
                        className={cn(resultCard, 'bg-card/70')}
                        aria-label="Thông tin câu hỏi"
                    >
                        <dl className="divide-primary/10 divide-y text-sm">
                            <div className="flex items-baseline justify-between gap-3 py-2">
                                <dt className="text-muted-foreground flex items-center gap-2">
                                    <Layers
                                        aria-hidden="true"
                                        className="text-primary size-4"
                                    />{' '}
                                    Danh mục
                                </dt>
                                <dd className="text-right font-semibold">
                                    {CATEGORY_LABELS[attempt.question.category]}
                                </dd>
                            </div>
                            <div className="flex items-baseline justify-between gap-3 py-2">
                                <dt className="text-muted-foreground flex items-center gap-2">
                                    <ChartNoAxesColumnIncreasing
                                        aria-hidden="true"
                                        className="text-primary size-4"
                                    />{' '}
                                    Độ khó
                                </dt>
                                <dd className="text-right font-semibold">
                                    {
                                        DIFFICULTY_LABELS[
                                            attempt.question.difficulty
                                        ]
                                    }
                                </dd>
                            </div>
                            {Number.isInteger(attempt.practiceCount) && (
                                <div className="flex items-baseline justify-between gap-3 py-2">
                                    <dt className="text-muted-foreground flex items-center gap-2">
                                        <Clock3
                                            aria-hidden="true"
                                            className="text-primary size-4"
                                        />
                                        Lần luyện
                                    </dt>
                                    <dd className="text-right font-semibold tabular-nums">
                                        {attempt.practiceCount}
                                    </dd>
                                </div>
                            )}
                        </dl>
                    </aside>
                )}
            </div>
            {(attempt.status === 'EVALUATING' || retry.isPending) && (
                <section className={resultCard}>
                    <EvaluationStatus />
                </section>
            )}
            {attempt.status === 'DRAFT' && (
                <p className={cn(resultCard, 'text-muted-foreground text-sm')}>
                    Lượt luyện tập chưa được nộp để đánh giá.
                </p>
            )}
            <div className="grid min-w-0 gap-3.5">
                {feedback && (
                    <section className={resultCard} aria-label="Phản hồi AI">
                        <h3 className="flex items-center gap-2 text-base font-extrabold">
                            <Sparkles
                                aria-hidden="true"
                                className="text-primary size-5"
                            />{' '}
                            Phản hồi AI
                        </h3>
                        <p className={resultProse}>{feedback.summary}</p>
                        <div
                            className={cn(
                                'mt-4 grid gap-3',
                                feedback.strengths.length > 0 &&
                                    feedback.improvements.length > 0 &&
                                    '@min-[680px]/session:grid-cols-2',
                            )}
                        >
                            {feedback.strengths.length > 0 && (
                                <section className="min-w-0 rounded-xl bg-emerald-500/7 p-4">
                                    <h4 className="flex items-center gap-2 font-bold text-emerald-800 dark:text-emerald-300">
                                        <CircleCheck
                                            aria-hidden="true"
                                            className="size-4"
                                        />{' '}
                                        Điểm làm tốt
                                    </h4>
                                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 marker:text-emerald-600">
                                        {feedback.strengths.map(
                                            (item, index) => (
                                                <li
                                                    key={index}
                                                    className={textClass}
                                                >
                                                    {item}
                                                </li>
                                            ),
                                        )}
                                    </ul>
                                </section>
                            )}
                            {feedback.improvements.length > 0 && (
                                <section className="min-w-0 rounded-xl bg-amber-500/8 p-4">
                                    <h4 className="flex items-center gap-2 font-bold text-amber-800 dark:text-amber-300">
                                        <Lightbulb
                                            aria-hidden="true"
                                            className="size-4"
                                        />{' '}
                                        Có thể cải thiện
                                    </h4>
                                    <ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-6 marker:text-amber-600">
                                        {feedback.improvements.map(
                                            (item, index) => (
                                                <li
                                                    key={index}
                                                    className={textClass}
                                                >
                                                    <strong>{item.area}</strong>
                                                    <p className="text-muted-foreground">
                                                        {item.suggestion}
                                                    </p>
                                                </li>
                                            ),
                                        )}
                                    </ul>
                                </section>
                            )}
                        </div>
                    </section>
                )}
                {(attempt.answer || attempt.referenceAnswer) && (
                    <div
                        className={cn(
                            'grid min-w-0 gap-3',
                            attempt.answer &&
                                attempt.referenceAnswer &&
                                '@min-[760px]/session:grid-cols-2',
                        )}
                    >
                        {attempt.answer && (
                            <section className={resultCard}>
                                <h3 className="flex items-center gap-2 font-bold">
                                    <FileText
                                        aria-hidden="true"
                                        className="text-primary size-5"
                                    />{' '}
                                    Câu trả lời đã gửi
                                </h3>
                                <p
                                    className={cn(
                                        resultProse,
                                        'bg-primary/4 rounded-xl px-4 py-3',
                                    )}
                                >
                                    {attempt.answer}
                                </p>
                            </section>
                        )}
                        {attempt.referenceAnswer && (
                            <details className={cn(resultCard, 'group')} open>
                                <summary className="focus-visible:outline-primary flex cursor-pointer list-none items-center gap-2 rounded-md font-bold focus-visible:outline-2 [&::-webkit-details-marker]:hidden">
                                    <BookOpen
                                        aria-hidden="true"
                                        className="text-primary size-5"
                                    />{' '}
                                    Đáp án tham khảo
                                    <ChevronDown
                                        aria-hidden="true"
                                        className="ml-auto size-4 group-open:rotate-180 motion-safe:transition-transform"
                                    />
                                </summary>
                                <p
                                    className={cn(
                                        resultProse,
                                        'bg-primary/4 rounded-xl px-4 py-3',
                                    )}
                                >
                                    {attempt.referenceAnswer}
                                </p>
                            </details>
                        )}
                    </div>
                )}
            </div>
            {attempt.status === 'FAILED' && !retry.isPending && (
                <p className={cn(resultCard, 'text-destructive text-sm')}>
                    {attempt.canRetry
                        ? 'Câu trả lời đã được lưu. Bạn có thể thử đánh giá lại.'
                        : 'Lượt này không thể đánh giá lại.'}
                </p>
            )}
            {retry.isError && <p role="alert">{retry.error.message}</p>}
            <footer
                className={cn(
                    'flex flex-wrap items-center justify-end gap-2 pt-2',
                    roundActions &&
                        '@min-[720px]/session:grid @min-[720px]/session:grid-cols-[1fr_auto_1fr]',
                )}
            >
                {roundActions && (
                    <>
                        <Button
                            type="button"
                            variant="outline"
                            className="justify-self-start"
                            onClick={roundActions.previous}
                            disabled={!roundActions.previous}
                        >
                            <ArrowLeft aria-hidden="true" /> Câu trước
                        </Button>
                        <div className="text-muted-foreground mr-auto text-center text-sm tabular-nums @min-[720px]/session:mr-0">
                            Câu {roundActions.position} / {roundActions.total}
                            {roundActions.total <= 10 && (
                                <div
                                    aria-hidden="true"
                                    className="mt-1.5 flex justify-center gap-1.5"
                                >
                                    {Array.from(
                                        { length: roundActions.total },
                                        (_, index) => (
                                            <span
                                                key={index}
                                                className={cn(
                                                    'size-1.5 rounded-full',
                                                    index + 1 ===
                                                        roundActions.position
                                                        ? 'bg-primary'
                                                        : 'bg-primary/20',
                                                )}
                                            />
                                        ),
                                    )}
                                </div>
                            )}
                        </div>
                    </>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                    {attempt.canRetry && (
                        <Button
                            disabled={retry.isPending}
                            onClick={() => retry.mutate()}
                        >
                            Thử lại đánh giá
                        </Button>
                    )}
                    {roundActions ? (
                        <Button
                            type="button"
                            variant="outline"
                            onClick={roundActions.practiceAgain}
                        >
                            <RotateCcw aria-hidden="true" /> Luyện lại câu này
                        </Button>
                    ) : (
                        <Button asChild variant="outline">
                            <Link
                                href={`/practice?question=${attempt.questionId}`}
                            >
                                <RotateCcw aria-hidden="true" /> Luyện lại
                            </Link>
                        </Button>
                    )}
                    {roundActions && (
                        <Button type="button" onClick={roundActions.next}>
                            {roundActions.nextLabel}{' '}
                            <ArrowRight aria-hidden="true" />
                        </Button>
                    )}
                </div>
            </footer>
        </section>
    );
}

function PracticeHistory() {
    const cache = useQueryClient();
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState('');
    const [filters, setFilters] = useState<PracticeHistoryFilters>({
        days: 30,
    });
    const searchTerm = search.trim();
    const appliedSearch = filters.search ?? '';
    useEffect(() => {
        if (searchTerm === appliedSearch) return;
        const timer = setTimeout(() => {
            setPage(1);
            setFilters((current) => ({
                ...current,
                search: searchTerm || undefined,
            }));
        }, 350);
        return () => clearTimeout(timer);
    }, [appliedSearch, searchTerm]);
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [deletion, setDeletion] = useState<PracticeDeletion | null>(null);
    const confirmingDeletion = useRef(false);
    const remove = useMutation({
        mutationFn: deletePracticeAttempts,
        retry: false,
        onSuccess: async ({ deleted }, input) => {
            setSelectedIds([]);
            setPage(1);
            if (input.scope === 'all') {
                cache.removeQueries({ queryKey: ['practice', 'attempt'] });
            } else {
                for (const id of input.ids) {
                    cache.removeQueries({
                        queryKey: attemptKey(id),
                        exact: true,
                    });
                }
            }
            await Promise.all([
                refreshPracticeProgress(cache),
                refreshPracticeSelection(cache),
            ]);
            toast.success(
                deleted
                    ? `Đã xóa ${deleted} lượt luyện tập.`
                    : 'Không còn lượt luyện tập để xóa.',
            );
        },
    });
    function openDeletion(input: PracticeDeletion) {
        remove.reset();
        setDeletion(input);
    }
    async function confirmDeletion() {
        if (!deletion || confirmingDeletion.current) return;
        confirmingDeletion.current = true;
        try {
            await remove.mutateAsync(deletion);
            setDeletion(null);
        } catch {
            // Keep the confirmation open so the user can retry.
        } finally {
            confirmingDeletion.current = false;
        }
    }
    const days = filters.days ?? 30;
    const history = useQuery({
        queryKey: ['practice', 'history', page, filters],
        queryFn: () => listPracticeAttempts(page, filters),
    });
    const metrics = useQuery({
        queryKey: ['practice', 'stats', days],
        queryFn: () => getPracticeStats(days),
        retry: false,
    });
    const current = metrics.data?.current;
    const previousScore = metrics.data?.previous.averageScore;
    const delta =
        current?.averageScore != null && previousScore != null
            ? current.averageScore - previousScore
            : null;
    const formatScore = new Intl.NumberFormat('vi-VN', {
        maximumFractionDigits: 2,
    });
    const date = new Intl.DateTimeFormat('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        dateStyle: 'short',
        timeStyle: 'short',
    });
    const data = history.data;
    const hasHistoryFilters =
        filters.days !== undefined ||
        filters.status !== undefined ||
        Boolean(appliedSearch);
    const allHistory = useQuery({
        queryKey: ['practice', 'history', 1, {}],
        queryFn: () => listPracticeAttempts(1, {}),
        enabled: hasHistoryFilters && data?.pagination.total === 0,
    });
    const visibleItems = data?.items ?? [];
    const noHistory =
        data?.pagination.total === 0 &&
        (!hasHistoryFilters || allHistory.data?.pagination.total === 0);
    const pageIds = visibleItems.map((item) => item.id);
    const selectedOnPage = pageIds.filter((id) => selectedIds.includes(id));
    const allOnPageSelected =
        pageIds.length > 0 && selectedOnPage.length === pageIds.length;
    const deleteAll = deletion?.scope === 'all';
    const deleteCount =
        deletion?.scope === 'selected' ? deletion.ids.length : 0;
    return (
        <div className="space-y-5">
            <AppPageHeader
                eyebrow="Luyện tập"
                title="Lịch sử luyện tập"
                description="Xem lại phản hồi và theo dõi tiến bộ qua các lượt luyện tập."
            />
            {metrics.isPending ? (
                <PracticeLoading label="Đang tải thống kê…" />
            ) : metrics.isError ? (
                <LoadError retry={() => void metrics.refetch()} />
            ) : (
                <PracticeMetrics
                    items={[
                        {
                            label: `Lượt luyện tập · ${days} ngày`,
                            value: current?.attempts ?? '—',
                            icon: CalendarDays,
                            iconBackground: 'bg-primary/10',
                        },
                        {
                            label: 'Điểm trung bình',
                            value:
                                current?.averageScore == null
                                    ? '—'
                                    : `${formatScore.format(current.averageScore)}/10`,
                            icon: Star,
                            color: 'text-amber-600',
                            iconBackground: 'bg-amber-500/10',
                        },
                        {
                            label: 'So với kỳ trước',
                            value:
                                delta === null
                                    ? '—'
                                    : new Intl.NumberFormat('vi-VN', {
                                          signDisplay: 'exceptZero',
                                          maximumFractionDigits: 2,
                                      }).format(delta),
                            icon: TrendingUp,
                            iconBackground:
                                delta != null && delta < 0
                                    ? 'bg-rose-500/9'
                                    : 'bg-emerald-500/9',
                            color:
                                delta != null && delta < 0
                                    ? 'text-rose-600'
                                    : 'text-emerald-600',
                        },
                        {
                            label: 'Câu đã luyện',
                            value: current?.questions ?? '—',
                            icon: Layers,
                            iconBackground: 'bg-primary/10',
                        },
                    ]}
                />
            )}
            <div
                className={cn(
                    practiceSurface,
                    'grid gap-2.5 p-2.5 sm:grid-cols-2 lg:grid-cols-[minmax(12rem,1fr)_minmax(10rem,20%)_minmax(10rem,20%)]',
                )}
            >
                <div className="relative min-w-0 sm:col-span-2 lg:col-span-1">
                    <Search
                        aria-hidden="true"
                        className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                    />
                    <Input
                        type="search"
                        aria-label="Tìm câu hỏi hoặc chủ đề trong lịch sử"
                        placeholder="Tìm câu hỏi hoặc chủ đề trong lịch sử"
                        maxLength={120}
                        value={search}
                        className="border-primary/15 h-10 rounded-xl bg-transparent pl-9"
                        onChange={(event) => {
                            setSearch(event.target.value);
                            setSelectedIds([]);
                        }}
                    />
                </div>
                <Select
                    value={filters.status ?? 'all'}
                    onValueChange={(
                        status:
                            | NonNullable<PracticeHistoryFilters['status']>
                            | 'all',
                    ) => {
                        setFilters({
                            ...filters,
                            status: status === 'all' ? undefined : status,
                        });
                        setSelectedIds([]);
                        setPage(1);
                    }}
                >
                    <SelectTrigger
                        aria-label="Trạng thái lượt luyện tập"
                        className="border-primary/15 min-w-0 rounded-xl"
                    >
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">Tất cả trạng thái</SelectItem>
                        {Object.entries(practiceStatusLabels).map(
                            ([status, label]) => (
                                <SelectItem key={status} value={status}>
                                    {label}
                                </SelectItem>
                            ),
                        )}
                    </SelectContent>
                </Select>
                <Select
                    value={String(filters.days ?? 'all')}
                    onValueChange={(range) => {
                        setFilters({
                            ...filters,
                            days:
                                range === 'all'
                                    ? undefined
                                    : (Number(range) as 7 | 30 | 90),
                        });
                        setSelectedIds([]);
                        setPage(1);
                    }}
                >
                    <SelectTrigger
                        aria-label="Khoảng thời gian"
                        className="border-primary/15 min-w-0 rounded-xl"
                    >
                        <CalendarDays
                            aria-hidden="true"
                            className="text-muted-foreground size-4 shrink-0"
                        />
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">Mọi thời điểm</SelectItem>
                        {[7, 30, 90].map((day) => (
                            <SelectItem key={day} value={String(day)}>
                                {day} ngày gần đây
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            {searchTerm !== appliedSearch ||
            history.isPending ||
            allHistory.isLoading ? (
                <PracticeLoading />
            ) : history.isError ? (
                <LoadError retry={() => void history.refetch()} />
            ) : (
                data && (
                    <section
                        className={cn(practiceSurface, 'overflow-hidden')}
                        aria-label="Các lượt luyện tập"
                    >
                        {!noHistory && (
                            <div className="border-primary/12 flex flex-wrap items-center gap-2 border-b px-4 py-3.5 sm:px-5">
                                <ChartNoAxesColumnIncreasing
                                    aria-hidden="true"
                                    className="text-primary size-4"
                                />
                                <h2 className="font-extrabold">
                                    {appliedSearch
                                        ? `${data.pagination.total} kết quả tìm kiếm`
                                        : `${data.pagination.total} lượt luyện tập`}
                                </h2>
                                <div className="ml-auto flex flex-wrap items-center gap-2">
                                    {selectedOnPage.length > 0 && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            disabled={remove.isPending}
                                            onClick={() =>
                                                openDeletion({
                                                    scope: 'selected',
                                                    ids: selectedOnPage,
                                                })
                                            }
                                        >
                                            Xóa đã chọn ({selectedOnPage.length}
                                            )
                                        </Button>
                                    )}
                                    {!noHistory && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            className="border-destructive/35! text-destructive! hover:bg-destructive/8! hover:text-destructive! rounded-xl!"
                                            size="sm"
                                            disabled={remove.isPending}
                                            onClick={() =>
                                                openDeletion({ scope: 'all' })
                                            }
                                        >
                                            <Trash2 aria-hidden="true" /> Xóa
                                            toàn bộ
                                        </Button>
                                    )}
                                </div>
                            </div>
                        )}
                        {noHistory ? (
                            <div className="flex min-h-[23rem] flex-col items-center justify-center px-5 py-7 text-center sm:min-h-[26rem]">
                                <Image
                                    src="/images/practice/practice-history-library-empty.png"
                                    width={1536}
                                    height={1024}
                                    alt=""
                                    sizes="(min-width: 640px) 360px, 72vw"
                                    className="h-auto w-[min(100%,17rem)] select-none sm:w-[min(100%,22.5rem)]"
                                />
                                <h2 className="mt-2 text-xl font-extrabold tracking-tight sm:text-2xl">
                                    Chưa có lịch sử luyện tập
                                </h2>
                                <p className="text-muted-foreground mt-2 max-w-md text-sm leading-relaxed">
                                    Hãy bắt đầu luyện tập để theo dõi tiến bộ
                                    của bạn.
                                </p>
                                <Button
                                    asChild
                                    className="mt-5 h-11 rounded-xl! px-5 font-semibold"
                                >
                                    <Link href="/practice">
                                        <Play aria-hidden="true" /> Bắt đầu
                                        luyện tập
                                    </Link>
                                </Button>
                            </div>
                        ) : visibleItems.length === 0 ? (
                            <div className="space-y-3 p-5 text-sm sm:p-6">
                                <h2 className="text-base font-bold">
                                    {appliedSearch
                                        ? 'Không tìm thấy lượt luyện tập khớp từ khóa'
                                        : 'Chưa có lượt luyện tập phù hợp với bộ lọc'}
                                </h2>
                                {appliedSearch ? (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => setSearch('')}
                                    >
                                        Xóa từ khóa
                                    </Button>
                                ) : page === 1 && hasHistoryFilters ? (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => {
                                            setFilters({});
                                            setSelectedIds([]);
                                            setSearch('');
                                        }}
                                    >
                                        Xem mọi lượt luyện tập
                                    </Button>
                                ) : null}
                                {page > 1 && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => setPage(1)}
                                    >
                                        Về trang đầu
                                    </Button>
                                )}
                            </div>
                        ) : (
                            <>
                                <label className="text-muted-foreground flex cursor-pointer items-center gap-2 px-4 py-2.5 text-xs sm:px-5">
                                    <input
                                        type="checkbox"
                                        className="accent-primary size-4"
                                        checked={allOnPageSelected}
                                        ref={(input) => {
                                            if (input) {
                                                input.indeterminate =
                                                    selectedOnPage.length > 0 &&
                                                    !allOnPageSelected;
                                            }
                                        }}
                                        disabled={remove.isPending}
                                        onChange={(event) =>
                                            setSelectedIds(
                                                event.target.checked
                                                    ? pageIds
                                                    : [],
                                            )
                                        }
                                    />
                                    Chọn mọi lượt trên trang này
                                </label>
                                <table
                                    className="block w-full table-fixed text-left text-sm xl:table"
                                    aria-label="Lịch sử luyện tập"
                                >
                                    <thead className="text-muted-foreground bg-primary/7 hidden text-xs xl:table-header-group">
                                        <tr>
                                            <th
                                                scope="col"
                                                className="w-[5%] px-4"
                                            >
                                                <span className="sr-only">
                                                    Chọn lượt
                                                </span>
                                            </th>
                                            <th
                                                scope="col"
                                                className="w-[28%] py-3 pr-2"
                                            >
                                                Câu hỏi
                                            </th>
                                            <th
                                                scope="col"
                                                className="w-[17%] py-3 pr-2"
                                            >
                                                Chủ đề
                                            </th>
                                            <th
                                                scope="col"
                                                className="w-[9%] py-3"
                                            >
                                                Điểm
                                            </th>
                                            <th
                                                scope="col"
                                                className="w-[16%] py-3"
                                            >
                                                Thời gian
                                            </th>
                                            <th
                                                scope="col"
                                                className="w-[13%] py-3"
                                            >
                                                Trạng thái
                                            </th>
                                            <th
                                                scope="col"
                                                className="w-[12%] py-3"
                                            >
                                                Thao tác
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-border/65 block divide-y xl:table-row-group">
                                        {visibleItems.map((item) => (
                                            <tr
                                                key={item.id}
                                                className="hover:bg-primary/3 flex flex-wrap items-center gap-2 px-4 py-3 xl:table-row xl:px-0 xl:py-0"
                                            >
                                                <td className="xl:px-4">
                                                    <input
                                                        type="checkbox"
                                                        aria-label={`Chọn lượt luyện tập ${item.question?.content ?? ''} ${date.format(new Date(item.createdAt))}`}
                                                        className="accent-primary size-4"
                                                        checked={selectedIds.includes(
                                                            item.id,
                                                        )}
                                                        disabled={
                                                            remove.isPending
                                                        }
                                                        onChange={(event) => {
                                                            const checked =
                                                                event.target
                                                                    .checked;
                                                            setSelectedIds(
                                                                (ids) =>
                                                                    checked
                                                                        ? [
                                                                              ...ids,
                                                                              item.id,
                                                                          ]
                                                                        : ids.filter(
                                                                              (
                                                                                  id,
                                                                              ) =>
                                                                                  id !==
                                                                                  item.id,
                                                                          ),
                                                            );
                                                        }}
                                                    />
                                                </td>
                                                <td className="min-w-0 flex-1 basis-[calc(100%-2rem)] text-sm font-bold [overflow-wrap:anywhere] xl:py-3.5 xl:pr-2">
                                                    <span className="line-clamp-3">
                                                        {item.question
                                                            ?.content ??
                                                            'Lượt luyện tập'}
                                                    </span>
                                                </td>
                                                <td className="min-w-0 xl:pr-2">
                                                    <span className="bg-primary/10 text-primary inline-block max-w-full rounded-md px-1.5 py-1 text-xs font-semibold [overflow-wrap:anywhere]">
                                                        {item.question?.topic ??
                                                            '—'}
                                                    </span>
                                                </td>
                                                <td className="text-sm font-bold tabular-nums">
                                                    {item.status ===
                                                        'COMPLETED' &&
                                                    item.score !== null ? (
                                                        <span
                                                            className={cn(
                                                                'inline-block rounded-lg px-2 py-1',
                                                                item.score >= 7
                                                                    ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                                                                    : item.score <
                                                                        5
                                                                      ? 'bg-destructive/8 text-destructive'
                                                                      : 'bg-amber-500/10 text-amber-800 dark:text-amber-300',
                                                            )}
                                                        >
                                                            {formatScore.format(
                                                                item.score,
                                                            )}
                                                            /10
                                                        </span>
                                                    ) : (
                                                        '—'
                                                    )}
                                                </td>
                                                <td className="text-muted-foreground text-xs tabular-nums">
                                                    <time
                                                        dateTime={
                                                            item.createdAt
                                                        }
                                                    >
                                                        {date.format(
                                                            new Date(
                                                                item.createdAt,
                                                            ),
                                                        )}
                                                    </time>
                                                </td>
                                                <td>
                                                    <span
                                                        className={`inline-block rounded-md px-1.5 py-1 text-xs font-semibold ${item.status === 'COMPLETED' ? 'bg-emerald-50 text-emerald-800' : item.status === 'FAILED' ? 'bg-rose-50 text-rose-800' : 'bg-primary/9 text-primary'}`}
                                                    >
                                                        {
                                                            practiceStatusLabels[
                                                                item.status
                                                            ]
                                                        }
                                                    </span>
                                                </td>
                                                <td className="ml-auto">
                                                    <div className="flex gap-1">
                                                        <Button
                                                            asChild
                                                            size="icon-sm"
                                                            variant="ghost"
                                                            className="bg-primary/8 text-primary hover:bg-primary/15 rounded-lg!"
                                                        >
                                                            <Link
                                                                href={`/practice?question=${item.questionId}`}
                                                                aria-label="Luyện tập lại"
                                                                title="Luyện tập lại"
                                                            >
                                                                <Play
                                                                    className="size-4"
                                                                    aria-hidden="true"
                                                                />
                                                            </Link>
                                                        </Button>
                                                        <Button
                                                            asChild
                                                            size="icon-sm"
                                                            variant="ghost"
                                                        >
                                                            <Link
                                                                href={`/practice?attempt=${item.id}`}
                                                                aria-label="Xem lượt luyện tập"
                                                                title="Xem lượt luyện tập"
                                                            >
                                                                <FileText
                                                                    className="size-4"
                                                                    aria-hidden="true"
                                                                />
                                                            </Link>
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            size="icon-sm"
                                                            variant="ghost"
                                                            aria-label="Xóa lượt luyện tập"
                                                            title="Xóa lượt luyện tập"
                                                            disabled={
                                                                remove.isPending
                                                            }
                                                            onClick={() =>
                                                                openDeletion({
                                                                    scope: 'selected',
                                                                    ids: [
                                                                        item.id,
                                                                    ],
                                                                })
                                                            }
                                                        >
                                                            <Trash2
                                                                aria-hidden="true"
                                                                className="size-4"
                                                            />
                                                        </Button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </>
                        )}
                        {data.items.length > 0 && (
                            <ListPagination
                                compact
                                page={data.pagination.page}
                                pageSize={data.pagination.limit}
                                total={data.pagination.total}
                                totalPages={data.pagination.totalPages}
                                itemLabel="lượt luyện tập"
                                onPageChange={(nextPage) => {
                                    setSelectedIds([]);
                                    setPage(nextPage);
                                }}
                            />
                        )}
                    </section>
                )
            )}
            <MutationConfirmDialog
                open={deletion !== null}
                title={
                    deleteAll
                        ? 'Xóa toàn bộ lịch sử luyện tập?'
                        : `Xóa ${deleteCount} lượt luyện tập?`
                }
                description={
                    deleteAll
                        ? 'Toàn bộ lượt luyện tập của bạn sẽ bị xóa khỏi lịch sử và thống kê, kể cả các lượt nằm ngoài bộ lọc hiện tại.'
                        : 'Các lượt này sẽ bị xóa khỏi lịch sử và thống kê luyện tập của bạn.'
                }
                confirmLabel={
                    deleteAll ? 'Xóa toàn bộ lịch sử' : 'Xác nhận xóa'
                }
                pendingLabel="Đang xóa…"
                pending={remove.isPending}
                errorMessage={
                    remove.isError
                        ? remove.error.message ||
                          'Không thể xóa lượt luyện tập.'
                        : undefined
                }
                onOpenChange={(open) => !open && setDeletion(null)}
                onConfirm={confirmDeletion}
            />
        </div>
    );
}

function LoadError({ retry }: { retry: () => void }) {
    return (
        <div role="alert" className="space-y-3">
            <p>Không thể tải dữ liệu luyện tập.</p>
            <Button variant="outline" onClick={retry}>
                Thử lại
            </Button>
        </div>
    );
}
