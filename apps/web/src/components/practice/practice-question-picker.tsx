'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
    Bookmark,
    ArrowDownUp,
    CircleCheck,
    Ellipsis,
    Check,
    ChartNoAxesColumnIncreasing,
    ChevronDown,
    Clock3,
    Layers,
    LayoutGrid,
    Play,
    Search,
    RotateCcw,
    SquareCheck,
    Star,
    Shuffle,
} from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import { AppPageHeader } from '@/components/layout/app-page-header';
import { QuestionDetailPanel } from '@/components/question-bank/question-detail-dialog';
import { toast } from 'sonner';
import { DIFFICULTY_LABELS } from '@/components/question-bank/question-labels';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ListPagination } from '@/components/ui/list-pagination';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    useQuestionBookmarkMutation,
    useQuestionFilterOptions,
    useQuestions,
} from '@/hooks/question-bank';
import {
    getPracticeTopicGroups,
    getPracticeSavedSummary,
    type PracticeRoundParams,
    type PracticeTopicGroup,
} from '@/services/practice.service';
import type {
    QuestionDifficulty,
    QuestionListParams,
} from '@/types/question-bank';
import { PracticeMetrics, practiceSurface } from './practice-page-ui';
import { PracticeTechnologyFilter } from './practice-technology-filter';

const PAGE_SIZE = 8;
const ALL_TOPICS = '__all_topics__';
const ALL_DIFFICULTIES = 'all';
const sortLabels = {
    NEWEST: 'Mới nhất',
    OLDEST: 'Cũ nhất',
    TOPIC_ASC: 'Chủ đề A–Z',
} as const;

export function PracticeQuestionPicker({
    source,
    onStart,
}: {
    source: 'topics' | 'saved';
    onStart: (params: PracticeRoundParams, label?: string) => void;
}) {
    const saved = source === 'saved';
    const [topic, setTopic] = useState('');
    const [group, setGroup] = useState<PracticeTopicGroup>();
    const [technologies, setTechnologies] = useState<string[]>([]);
    const [difficulty, setDifficulty] = useState<
        QuestionDifficulty | typeof ALL_DIFFICULTIES
    >(ALL_DIFFICULTIES);
    const [page, setPage] = useState(1);
    const [sort, setSort] = useState<keyof typeof sortLabels>('NEWEST');
    const [progress, setProgress] = useState<'all' | 'done' | 'new'>('all');
    const [term, setTerm] = useState('');
    const [search, setSearch] = useState('');
    const searchRef = useRef<HTMLInputElement>(null);
    const focusSearch = useCallback(() => searchRef.current?.focus(), []);
    const resetSavedFilters = () => {
        setTerm('');
        setSearch('');
        setTopic('');
        setDifficulty(ALL_DIFFICULTIES);
        setPage(1);
        focusSearch();
    };
    useEffect(() => {
        if (term.trim() === search) return;
        const timer = window.setTimeout(() => {
            setSearch(term.trim());
            setPage(1);
        }, 350);
        return () => window.clearTimeout(timer);
    }, [term, search]);
    const round = {
        mode: saved ? undefined : ('topic' as const),
        search: !saved && search ? search : undefined,
        sort: saved ? undefined : sort,
        topic: topic || undefined,
        topicGroup: group?.key,
        technologies: technologies.length ? technologies : undefined,
        difficulty: difficulty === ALL_DIFFICULTIES ? undefined : difficulty,
        saved: saved || undefined,
        practiced: progress === 'all' ? undefined : progress === 'done',
    };
    const selectDifficulty = (
        value: QuestionDifficulty | typeof ALL_DIFFICULTIES,
    ) => {
        setDifficulty(value);
        setPage(1);
    };

    const params: QuestionListParams = {
        page,
        limit: PAGE_SIZE,
        topics: topic ? [topic] : undefined,
        topicGroup: group?.key,
        technologies: round.technologies,
        difficulty: round.difficulty,
        bookmarked: round.saved,
        practiced: round.practiced,
        sort,
        search: search || undefined,
    };
    const questions = useQuestions(params);
    const total =
        questions.isPlaceholderData || !questions.isSuccess
            ? undefined
            : questions.data.pagination.total;

    return (
        <section className="min-w-0 space-y-5 sm:space-y-6">
            {saved ? (
                <AppPageHeader
                    eyebrow="Thư viện cá nhân"
                    title="Câu hỏi đã lưu"
                    description="Tất cả câu hỏi bạn đã đánh dấu để ôn tập sau."
                />
            ) : (
                <AppPageHeader
                    eyebrow="Luyện tập"
                    title="Luyện tập theo chủ đề"
                    description="Chọn nhóm kiến thức và câu hỏi bạn muốn luyện tập."
                    className="bg-primary/7 rounded-2xl px-5 py-4 sm:px-6 lg:items-center"
                    actions={
                        <>
                            <Button
                                asChild
                                variant="outline"
                                className="border-primary/45! bg-transparent"
                            >
                                <Link href="/practice?view=random">
                                    <Shuffle aria-hidden="true" /> Luyện ngẫu
                                    nhiên
                                </Link>
                            </Button>
                            <Button
                                type="button"
                                disabled={
                                    !total ||
                                    questions.isFetching ||
                                    term.trim() !== search
                                }
                                onClick={() =>
                                    onStart(round, group?.label ?? 'Tất cả')
                                }
                            >
                                <Play
                                    aria-hidden="true"
                                    className="fill-current"
                                />
                                {total
                                    ? `Luyện tất cả ${total} câu`
                                    : 'Luyện tất cả'}
                            </Button>
                        </>
                    }
                />
            )}
            {saved && <SavedMetrics />}
            {saved && (
                <div
                    className={`${practiceSurface} grid items-center gap-2.5 p-2.5 sm:grid-cols-2 xl:grid-cols-[minmax(0,2.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto]`}
                >
                    <form
                        className="border-input bg-card/80 focus-within:border-primary/60 flex h-11 min-w-0 items-center gap-2 rounded-xl border px-3 sm:col-span-2 xl:col-span-1"
                        onSubmit={(event) => {
                            event.preventDefault();
                            setSearch(term.trim());
                            setPage(1);
                        }}
                    >
                        <button
                            type="submit"
                            className="text-primary shrink-0"
                            aria-label="Tìm kiếm câu đã lưu"
                        >
                            <Search aria-hidden="true" className="size-4" />
                        </button>
                        <input
                            aria-label="Tìm trong câu hỏi đã lưu"
                            maxLength={100}
                            value={term}
                            onChange={(event) => {
                                setTerm(event.target.value);
                                if (!event.target.value) {
                                    setSearch('');
                                    setPage(1);
                                }
                            }}
                            placeholder="Tìm trong câu hỏi đã lưu…"
                            className="placeholder:text-muted-foreground w-full min-w-0 text-sm outline-none"
                        />
                    </form>
                    <SavedTopicSelect
                        topic={topic}
                        onChange={(value) => {
                            setTopic(value);
                            setPage(1);
                        }}
                    />
                    <Select value={difficulty} onValueChange={selectDifficulty}>
                        <SelectTrigger
                            aria-label="Độ khó"
                            className="border-primary/15 bg-primary/3 min-w-0 rounded-xl"
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value={ALL_DIFFICULTIES}>
                                Tất cả độ khó
                            </SelectItem>
                            {Object.entries(DIFFICULTY_LABELS).map(
                                ([value, label]) => (
                                    <SelectItem key={value} value={value}>
                                        {label}
                                    </SelectItem>
                                ),
                            )}
                        </SelectContent>
                    </Select>
                    {(term || topic || difficulty !== ALL_DIFFICULTIES) && (
                        <Button variant="ghost" onClick={resetSavedFilters}>
                            Xóa bộ lọc
                        </Button>
                    )}
                </div>
            )}
            <div
                className={
                    saved
                        ? ''
                        : 'grid items-start gap-4 lg:grid-cols-[minmax(13rem,16rem)_minmax(0,1fr)]'
                }
            >
                {!saved && (
                    <aside
                        aria-label="Bộ lọc câu hỏi"
                        className={`${practiceSurface} overflow-hidden`}
                    >
                        <header className="border-primary/10 bg-primary/4 flex items-center justify-between gap-2 border-b px-3.5 py-3">
                            <h2 className="flex items-center gap-2 text-base font-extrabold">
                                <Layers
                                    aria-hidden="true"
                                    className="text-primary size-5"
                                />{' '}
                                Bộ lọc
                            </h2>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="border-primary/25! rounded-lg! bg-transparent"
                                onClick={() => {
                                    setGroup(undefined);
                                    setTechnologies([]);
                                    setProgress('all');
                                    selectDifficulty(ALL_DIFFICULTIES);
                                }}
                            >
                                <RotateCcw aria-hidden="true" /> Xóa bộ lọc
                            </Button>
                        </header>
                        <div className="divide-primary/12 divide-y px-3.5">
                            <PracticeTopicGroups
                                current={group?.key}
                                onChoose={(value) => {
                                    if (value?.key !== group?.key)
                                        setTechnologies([]);
                                    setGroup(value);
                                    setPage(1);
                                }}
                            />
                            <PracticeTechnologyFilter
                                key={group?.key ?? ALL_TOPICS}
                                topicGroup={group?.key}
                                selected={technologies}
                                onChange={(values) => {
                                    setTechnologies(values);
                                    setPage(1);
                                }}
                            />
                            <details open className="group py-3.5">
                                <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-extrabold [&::-webkit-details-marker]:hidden">
                                    <ChartNoAxesColumnIncreasing
                                        aria-hidden="true"
                                        className="text-primary size-4"
                                    />
                                    Độ khó
                                    <ChevronDown
                                        aria-hidden="true"
                                        className="ml-auto size-4 group-open:rotate-180"
                                    />
                                </summary>
                                <fieldset
                                    aria-label="Độ khó"
                                    className="mt-2.5 grid gap-1.5"
                                >
                                    {[
                                        [ALL_DIFFICULTIES, 'Tất cả'],
                                        ...Object.entries(DIFFICULTY_LABELS),
                                    ].map(([value, label]) => (
                                        <label
                                            key={value}
                                            className="flex cursor-pointer items-center gap-2 text-sm"
                                        >
                                            <input
                                                type="radio"
                                                name="topic-difficulty"
                                                checked={difficulty === value}
                                                className="accent-primary"
                                                onChange={() =>
                                                    selectDifficulty(
                                                        value as typeof difficulty,
                                                    )
                                                }
                                            />
                                            {label}
                                        </label>
                                    ))}
                                </fieldset>
                            </details>
                            <details open className="group py-3.5">
                                <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-extrabold [&::-webkit-details-marker]:hidden">
                                    <SquareCheck
                                        aria-hidden="true"
                                        className="text-primary size-4"
                                    />
                                    Trạng thái
                                    <ChevronDown
                                        aria-hidden="true"
                                        className="ml-auto size-4 group-open:rotate-180"
                                    />
                                </summary>
                                <fieldset
                                    aria-label="Trạng thái"
                                    className="mt-2.5 grid gap-1.5"
                                >
                                    {(
                                        [
                                            ['all', 'Tất cả'],
                                            ['new', 'Chưa luyện'],
                                            ['done', 'Đã luyện'],
                                        ] as const
                                    ).map(([value, label]) => (
                                        <label
                                            key={value}
                                            className="flex cursor-pointer items-center gap-2 text-sm"
                                        >
                                            <input
                                                type="radio"
                                                name="topic-progress"
                                                checked={progress === value}
                                                className="accent-primary"
                                                onChange={() => {
                                                    setProgress(value);
                                                    setPage(1);
                                                }}
                                            />
                                            {label}
                                        </label>
                                    ))}
                                </fieldset>
                            </details>
                        </div>
                    </aside>
                )}
                <div className="min-w-0 space-y-3">
                    {!saved && (
                        <div className="flex flex-wrap items-center gap-2">
                            <p
                                className="text-muted-foreground mr-auto text-sm font-semibold tabular-nums"
                                aria-live="polite"
                            >
                                {total === undefined
                                    ? 'Câu hỏi phù hợp'
                                    : `${total} câu hỏi phù hợp`}
                            </p>
                            <label className="border-primary/15 focus-within:border-primary/55 bg-card/60 flex h-10 min-w-0 flex-1 basis-44 items-center gap-2 rounded-xl border px-3 sm:max-w-80">
                                <Search
                                    aria-hidden="true"
                                    className="text-muted-foreground size-4 shrink-0"
                                />
                                <input
                                    ref={searchRef}
                                    aria-label="Tìm theo nội dung câu hỏi"
                                    maxLength={100}
                                    value={term}
                                    onChange={(event) =>
                                        setTerm(event.target.value)
                                    }
                                    placeholder="Tìm theo nội dung câu hỏi…"
                                    className="w-full min-w-0 text-sm outline-none"
                                />
                            </label>
                            <Select
                                value={sort}
                                onValueChange={(value) => {
                                    setSort(value as keyof typeof sortLabels);
                                    setPage(1);
                                }}
                            >
                                <SelectTrigger
                                    aria-label="Sắp xếp"
                                    className="h-10 w-32 rounded-xl"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {Object.entries(sortLabels).map(
                                        ([value, label]) => (
                                            <SelectItem
                                                key={value}
                                                value={value}
                                            >
                                                {label}
                                            </SelectItem>
                                        ),
                                    )}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                    <PracticeQuestionChoices
                        params={params}
                        questions={questions}
                        onSortChange={(value) => {
                            setSort(value);
                            setPage(1);
                        }}
                        onPageChange={setPage}
                        onClearFilters={saved ? resetSavedFilters : undefined}
                        onFocusFallback={focusSearch}
                        onChoose={(firstQuestionId) =>
                            onStart(
                                { ...round, firstQuestionId },
                                saved
                                    ? 'Câu hỏi đã lưu'
                                    : (group?.label ?? 'Tất cả'),
                            )
                        }
                    />
                </div>
            </div>
        </section>
    );
}

function PracticeTopicGroups({
    current,
    onChoose,
}: {
    current?: string;
    onChoose: (group?: PracticeTopicGroup) => void;
}) {
    const groups = useQuery({
        queryKey: ['practice', 'topic-groups'],
        queryFn: getPracticeTopicGroups,
    });
    if (groups.isPending)
        return (
            <p role="status" className="text-muted-foreground text-sm">
                Đang tải nhóm luyện tập…
            </p>
        );
    if (groups.isError)
        return (
            <div
                role="alert"
                className="flex flex-wrap items-center gap-2 text-sm"
            >
                Không thể tải nhóm luyện tập.
                <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void groups.refetch()}
                >
                    Thử lại
                </Button>
            </div>
        );
    if (!groups.data.length)
        return (
            <p className="text-muted-foreground text-sm">
                Chưa có câu hỏi để luyện theo chủ đề.
            </p>
        );

    const all = {
        key: ALL_TOPICS,
        label: 'Tất cả chủ đề',
        count: groups.data.reduce((total, group) => total + group.count, 0),
    };
    const activeGroup = groups.data.find(({ key }) => key === current) ?? all;
    return (
        <section className="space-y-2.5 py-3.5">
            <h2 className="flex items-center gap-2 text-sm font-extrabold">
                <Layers aria-hidden="true" className="text-primary size-4" />{' '}
                Chủ đề
                <span
                    title={`${activeGroup.count} câu trong ${activeGroup.label}`}
                    className="bg-primary/8 ml-auto rounded-md px-2 py-0.5 tabular-nums"
                >
                    {activeGroup.count}
                </span>
            </h2>
            <Select
                value={activeGroup.key}
                onValueChange={(key) =>
                    onChoose(groups.data.find((group) => group.key === key))
                }
            >
                <SelectTrigger
                    aria-label="Chủ đề"
                    className="border-primary/20 h-10 w-full rounded-xl bg-transparent"
                >
                    <LayoutGrid
                        aria-hidden="true"
                        className="text-primary size-4 shrink-0"
                    />
                    <span className="min-w-0 flex-1 truncate text-left">
                        <SelectValue />
                    </span>
                </SelectTrigger>
                <SelectContent>
                    {[all, ...groups.data].map((group) => (
                        <SelectItem key={group.key} value={group.key}>
                            {group.label}
                            <span className="text-muted-foreground ml-1 text-xs">
                                {' '}
                                · {group.count}
                            </span>
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </section>
    );
}

function SavedMetrics() {
    const summary = useQuery({
        queryKey: ['practice', 'saved-summary'],
        queryFn: getPracticeSavedSummary,
        retry: false,
    });
    const stats = summary.data;
    if (summary.isError)
        return (
            <div role="alert" className="flex items-center gap-2 text-sm">
                Không thể tải thống kê câu đã lưu.{' '}
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void summary.refetch()}
                >
                    Thử lại
                </Button>
            </div>
        );
    if (summary.isPending)
        return (
            <div
                role="status"
                className="grid grid-cols-2 gap-3 lg:grid-cols-4"
            >
                <span className="sr-only">Đang tải thống kê câu đã lưu…</span>
                {[0, 1, 2, 3].map((item) => (
                    <div
                        key={item}
                        aria-hidden="true"
                        className={`${practiceSurface} p-4`}
                    >
                        <div className="bg-muted h-11 rounded-md motion-safe:animate-pulse" />
                    </div>
                ))}
            </div>
        );
    return (
        <PracticeMetrics
            items={[
                {
                    label: 'Câu hỏi đã lưu',
                    value: stats?.saved ?? '—',
                    icon: Bookmark,
                    iconBackground: 'bg-primary/10',
                },
                {
                    label: 'Đã luyện',
                    value: stats?.practiced ?? '—',
                    icon: Check,
                    color: 'text-emerald-600',
                    iconBackground: 'bg-emerald-500/9',
                },
                {
                    label: 'Chưa luyện',
                    value: stats ? stats.saved - stats.practiced : '—',
                    icon: Clock3,
                    iconBackground: 'bg-primary/8',
                },
                {
                    label: 'Điểm trung bình',
                    value:
                        stats?.averageScore == null
                            ? '—'
                            : `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(stats.averageScore)}/10`,
                    icon: Star,
                    color: 'text-amber-600',
                    iconBackground: 'bg-amber-500/10',
                },
            ]}
        />
    );
}

function SavedTopicSelect({
    topic,
    onChange,
}: {
    topic: string;
    onChange: (topic: string) => void;
}) {
    const options = useQuestionFilterOptions();
    if (options.isError)
        return (
            <div
                role="alert"
                className="flex flex-wrap items-center gap-2 text-sm"
            >
                Không thể tải chủ đề.
                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void options.refetch()}
                >
                    Thử lại
                </Button>
            </div>
        );
    return (
        <Select
            value={topic || ALL_TOPICS}
            onValueChange={(value) =>
                onChange(value === ALL_TOPICS ? '' : value)
            }
            disabled={options.isPending}
        >
            <SelectTrigger
                className="border-primary/15 bg-primary/3 min-w-0 rounded-xl"
                aria-label="Chủ đề"
            >
                <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-w-[var(--radix-select-content-available-width)]">
                <SelectItem value={ALL_TOPICS}>Tất cả chủ đề</SelectItem>
                {options.data?.topics.map(({ value, label }) => (
                    <SelectItem
                        key={value}
                        value={value}
                        className="[overflow-wrap:anywhere]"
                    >
                        {label}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}

function PracticeQuestionChoices({
    params,
    onPageChange,
    onClearFilters,
    onFocusFallback,
    onChoose,
    onSortChange,
    questions,
}: {
    params: QuestionListParams;
    onPageChange: (page: number) => void;
    onClearFilters?: () => void;
    onFocusFallback: () => void;
    onChoose: (id: string) => void;
    onSortChange: (sort: keyof typeof sortLabels) => void;
    questions: ReturnType<typeof useQuestions>;
}) {
    const bookmark = useQuestionBookmarkMutation();
    const [detailId, setDetailId] = useState<string | null>(null);
    const detailTrigger = useRef<HTMLElement | null>(null);
    const onDetailOpenChange = useCallback(
        (open: boolean) => {
            if (open) return;
            setDetailId(null);
            requestAnimationFrame(() => {
                if (detailTrigger.current?.isConnected)
                    detailTrigger.current.focus();
                else onFocusFallback();
            });
        },
        [onFocusFallback],
    );
    const lastPage = Math.max(1, questions.data?.pagination.totalPages ?? 1);
    const correctingPage =
        params.bookmarked &&
        questions.isSuccess &&
        !questions.isPlaceholderData &&
        (params.page ?? 1) > lastPage;
    useEffect(() => {
        if (correctingPage) onPageChange(lastPage);
    }, [correctingPage, lastPage, onPageChange]);
    function toggleBookmark(
        questionId: string,
        isBookmarked: boolean,
        fromDetail = false,
    ) {
        bookmark.mutate(
            { questionId, isBookmarked },
            {
                onSuccess: () => {
                    if (fromDetail && isBookmarked) {
                        detailTrigger.current = null;
                        onDetailOpenChange(false);
                    }
                },
                onError: () =>
                    toast.error('Không thể cập nhật câu hỏi đã lưu.'),
            },
        );
    }
    const detail = params.bookmarked && (
        <QuestionDetailPanel
            questionId={detailId}
            open={detailId !== null}
            restoreFocus={false}
            bookmarkPending={
                detailId !== null && bookmark.pendingQuestionIds.has(detailId)
            }
            onOpenChange={onDetailOpenChange}
            onToggleBookmark={(question) =>
                toggleBookmark(question.id, question.isBookmarked, true)
            }
        />
    );

    if (
        questions.isPending ||
        (questions.isPlaceholderData && detailId === null) ||
        (correctingPage && detailId === null)
    )
        return (
            <div role="status" aria-busy="true" className="space-y-2">
                <span className="sr-only">Đang tải câu hỏi…</span>
                {[0, 1, 2].map((row) => (
                    <div
                        key={row}
                        aria-hidden="true"
                        className={`${practiceSurface} px-4 py-3`}
                    >
                        <div className="bg-muted h-4 w-3/4 rounded motion-safe:animate-pulse" />
                    </div>
                ))}
            </div>
        );
    if (questions.isError)
        return (
            <div
                role="alert"
                className="flex flex-wrap items-center gap-2 text-sm"
            >
                Không thể tải câu hỏi.
                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void questions.refetch()}
                >
                    Thử lại
                </Button>
            </div>
        );
    const { items, pagination } = questions.data;
    const filtered = Boolean(
        params.topics || params.difficulty || params.search,
    );
    if (!items.length && params.bookmarked && !filtered)
        return (
            <section
                className={`${practiceSurface} flex min-h-[22rem] flex-col items-center justify-center px-5 py-7 text-center sm:min-h-[26rem] sm:py-8`}
            >
                <Image
                    src="/images/practice/practice-saved-empty-illustration.png"
                    alt=""
                    width={1536}
                    height={1024}
                    sizes="(min-width: 640px) 380px, 72vw"
                    className="h-auto w-[min(100%,17rem)] select-none sm:w-[min(100%,23.75rem)]"
                />
                <h2 className="mt-3 text-xl font-extrabold tracking-tight sm:text-2xl">
                    Bạn chưa lưu câu hỏi nào để luyện tập.
                </h2>
                <p className="text-muted-foreground mt-2 max-w-md text-sm leading-relaxed">
                    Hãy đánh dấu những câu hỏi bạn muốn ôn lại để truy cập nhanh
                    tại đây.
                </p>
                <Button
                    asChild
                    className="mt-5 h-11 rounded-xl! px-5 font-semibold"
                >
                    <Link href="/questions">
                        <Bookmark aria-hidden="true" /> Mở ngân hàng câu hỏi
                    </Link>
                </Button>
            </section>
        );
    if (!items.length)
        return (
            <div
                className={`${params.bookmarked ? practiceSurface + ' px-4 py-8 text-center' : ''} space-y-3`}
            >
                {params.bookmarked && (
                    <Bookmark
                        aria-hidden="true"
                        className="text-primary mx-auto size-6"
                    />
                )}
                <h2 className="text-base font-bold">
                    Không có câu hỏi phù hợp.
                </h2>
                {params.bookmarked && (
                    <Button variant="outline" onClick={onClearFilters}>
                        Xóa bộ lọc
                    </Button>
                )}
                {!params.bookmarked && params.page > 1 && (
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onPageChange(1)}
                    >
                        Về trang đầu
                    </Button>
                )}
                {detail}
            </div>
        );
    return (
        <div className="min-w-0">
            {params.bookmarked && (
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-lg font-bold" aria-live="polite">
                        {pagination.total} câu hỏi {filtered && 'phù hợp'}
                    </h2>
                    <Select
                        value={params.sort ?? 'NEWEST'}
                        onValueChange={(value) =>
                            onSortChange(value as keyof typeof sortLabels)
                        }
                    >
                        <SelectTrigger
                            aria-label="Sắp xếp câu hỏi đã lưu"
                            className="bg-card w-auto min-w-44 gap-2 rounded-xl"
                        >
                            <ArrowDownUp
                                aria-hidden="true"
                                className="text-muted-foreground size-4"
                            />
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="NEWEST">
                                Mới lưu gần đây
                            </SelectItem>
                            <SelectItem value="OLDEST">Lưu lâu nhất</SelectItem>
                            <SelectItem value="TOPIC_ASC">
                                Chủ đề A–Z
                            </SelectItem>
                        </SelectContent>
                    </Select>
                </div>
            )}
            <ul
                className={
                    params.bookmarked
                        ? 'space-y-2'
                        : `${practiceSurface} divide-primary/10 divide-y px-2 sm:px-3`
                }
            >
                {items.map((question) => (
                    <li
                        key={question.id}
                        className={`${params.bookmarked ? `${practiceSurface} grid-cols-[auto_minmax(0,1fr)_auto_2rem] gap-x-3 gap-y-2 px-3 py-3 sm:px-5 lg:min-h-[5.125rem] lg:grid-cols-[3rem_minmax(0,1fr)_minmax(9rem,17%)_9rem_2rem] lg:gap-x-5` : 'hover:bg-primary/3 grid-cols-[auto_minmax(0,1fr)_auto] gap-2.5 rounded-xl px-2 py-3 sm:gap-3 sm:px-3'} grid items-center`}
                    >
                        <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            className={
                                params.bookmarked
                                    ? 'bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary size-10 rounded-xl lg:size-12 [&_svg]:size-5'
                                    : 'text-primary'
                            }
                            disabled={bookmark.pendingQuestionIds.has(
                                question.id,
                            )}
                            aria-label={`${question.isBookmarked ? 'Bỏ lưu' : 'Lưu'}: ${question.content}`}
                            aria-busy={bookmark.pendingQuestionIds.has(
                                question.id,
                            )}
                            onClick={() =>
                                toggleBookmark(
                                    question.id,
                                    question.isBookmarked,
                                )
                            }
                        >
                            <Bookmark
                                aria-hidden="true"
                                className={
                                    params.bookmarked
                                        ? 'fill-primary/15 stroke-[2.2]'
                                        : question.isBookmarked
                                          ? 'fill-current'
                                          : ''
                                }
                            />
                        </Button>
                        <div
                            className={`min-w-0 [overflow-wrap:anywhere] ${params.bookmarked ? 'col-span-2 lg:col-span-1' : ''}`}
                        >
                            {params.bookmarked ? (
                                <button
                                    id={`saved-question-${question.id}`}
                                    type="button"
                                    className="hover:text-primary focus-visible:outline-primary rounded-sm text-left text-[16px] leading-[1.3] font-extrabold tracking-[-0.025em] focus-visible:outline-2 focus-visible:outline-offset-2 lg:text-[19px]"
                                    onClick={(event) => {
                                        detailTrigger.current =
                                            event.currentTarget;
                                        setDetailId(question.id);
                                    }}
                                >
                                    {question.content}
                                </button>
                            ) : (
                                <p className="text-sm leading-snug font-bold sm:text-base">
                                    {question.content}
                                </p>
                            )}
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                                <span className="bg-primary/10 text-primary rounded-md px-1.5 py-0.5 font-semibold">
                                    {question.topic}
                                </span>
                                <span
                                    className={`rounded-md px-1.5 py-0.5 font-semibold ${question.difficulty === 'EASY' ? 'bg-emerald-50 text-emerald-800' : question.difficulty === 'HARD' ? 'bg-rose-50 text-rose-800' : 'bg-amber-50 text-amber-800'}`}
                                >
                                    {DIFFICULTY_LABELS[question.difficulty]}
                                </span>
                            </div>
                        </div>
                        {params.bookmarked && (
                            <div className="lg:border-primary/15 col-start-2 row-start-2 flex min-w-0 items-center gap-2 text-[13px] leading-tight lg:col-start-3 lg:row-start-1 lg:min-h-10 lg:border-x lg:px-5">
                                {question.practice && (
                                    <>
                                        {question.practice.practiced ? (
                                            <CircleCheck
                                                aria-hidden="true"
                                                className="size-4 shrink-0 text-green-700"
                                            />
                                        ) : (
                                            <Clock3
                                                aria-hidden="true"
                                                className="text-muted-foreground size-4 shrink-0"
                                            />
                                        )}
                                        <div>
                                            <p
                                                className={
                                                    question.practice.practiced
                                                        ? 'font-semibold text-green-800'
                                                        : 'text-muted-foreground'
                                                }
                                            >
                                                {question.practice.practiced
                                                    ? 'Đã luyện'
                                                    : 'Chưa luyện'}
                                            </p>
                                            {question.practice.latestScore !=
                                                null && (
                                                <p className="text-muted-foreground whitespace-nowrap tabular-nums">
                                                    Điểm:{' '}
                                                    {question.practice.latestScore.toLocaleString(
                                                        'vi-VN',
                                                    )}
                                                    /10
                                                </p>
                                            )}
                                        </div>
                                    </>
                                )}
                            </div>
                        )}
                        <Button
                            size="icon-sm"
                            variant={
                                params.bookmarked &&
                                question.practice?.practiced
                                    ? 'outline'
                                    : 'default'
                            }
                            className={
                                params.bookmarked
                                    ? `col-span-2 col-start-3 row-start-2 h-9 w-auto gap-1.5 rounded-lg! px-3 text-[13px] font-bold lg:col-span-1 lg:col-start-4 lg:row-start-1 lg:h-10 lg:min-w-32 lg:justify-self-center lg:px-4 lg:text-sm ${question.practice?.practiced ? 'border-primary/40 text-primary hover:bg-primary/10 hover:text-primary' : ''}`
                                    : 'bg-primary/10 text-primary hover:bg-primary/20 rounded-xl!'
                            }
                            onClick={() => onChoose(question.id)}
                            aria-label={`${params.bookmarked && question.practice?.practiced ? 'Luyện lại' : 'Luyện tập'}: ${question.content}`}
                        >
                            <Play
                                aria-hidden="true"
                                className={
                                    params.bookmarked
                                        ? 'size-4'
                                        : 'size-4 fill-current'
                                }
                            />
                            {params.bookmarked &&
                                (question.practice?.practiced
                                    ? 'Luyện lại'
                                    : 'Luyện tập')}
                        </Button>
                        {params.bookmarked && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon-sm"
                                        className="text-muted-foreground hover:text-primary col-start-4 row-start-1 justify-self-end lg:col-start-5"
                                        aria-label={`Thao tác: ${question.content}`}
                                    >
                                        <Ellipsis aria-hidden="true" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuItem
                                        onSelect={() => {
                                            detailTrigger.current =
                                                document.getElementById(
                                                    `saved-question-${question.id}`,
                                                );
                                            setDetailId(question.id);
                                        }}
                                    >
                                        Xem chi tiết
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                        disabled={bookmark.pendingQuestionIds.has(
                                            question.id,
                                        )}
                                        onSelect={() =>
                                            toggleBookmark(question.id, true)
                                        }
                                    >
                                        Bỏ lưu
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                    </li>
                ))}
            </ul>
            {detail}
            <ListPagination
                compact={!params.bookmarked}
                className={
                    params.bookmarked
                        ? 'items-center sm:justify-center [&>nav]:self-center [&>p]:sr-only'
                        : undefined
                }
                page={pagination.page}
                pageSize={pagination.limit}
                total={pagination.total}
                totalPages={pagination.totalPages}
                itemLabel="câu hỏi"
                onPageChange={onPageChange}
            />
        </div>
    );
}
