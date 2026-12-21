'use client';

import Image from 'next/image';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimateIcon } from '@animate-ui/react/icons';
import { AnimatePresence } from 'motion/react';
import type { LucideIcon } from 'lucide-react';
import {
    BarChart3,
    Bookmark,
    BookmarkCheck,
    BookOpen,
    BriefcaseBusiness,
    Dices,
    CircleAlert,
    Layers3,
    ListFilter,
    LoaderCircle,
    RotateCcw,
    Search,
    SlidersHorizontal,
    X,
} from 'lucide-react';
import type { PulsoIcon } from 'pulsoicon-react';
import { Binary as AnimatedBinary } from 'pulsoicon-react/icons/binary';
import { Bot as AnimatedBot } from 'pulsoicon-react/icons/bot';
import { Braces as AnimatedBraces } from 'pulsoicon-react/icons/braces';
import { BrainCircuit as AnimatedBrainCircuit } from 'pulsoicon-react/icons/brain-circuit';
import { BriefcaseBusiness as AnimatedBriefcase } from 'pulsoicon-react/icons/briefcase-business';
import { Cloud as AnimatedCloud } from 'pulsoicon-react/icons/cloud';
import { Code as AnimatedCode } from 'pulsoicon-react/icons/code';
import { CodeXml as AnimatedCodeXml } from 'pulsoicon-react/icons/code-xml';
import { Cpu as AnimatedCpu } from 'pulsoicon-react/icons/cpu';
import { Database as AnimatedDatabase } from 'pulsoicon-react/icons/database';
import { Gauge as AnimatedGauge } from 'pulsoicon-react/icons/gauge';
import { GitBranch as AnimatedGitBranch } from 'pulsoicon-react/icons/git-branch';
import { Handshake as AnimatedHandshake } from 'pulsoicon-react/icons/handshake';
import { HeartHandshake as AnimatedHeartHandshake } from 'pulsoicon-react/icons/heart-handshake';
import { Layers as AnimatedLayers } from 'pulsoicon-react/icons/layers';
import { ListFilter as AnimatedListFilter } from 'pulsoicon-react/icons/list-filter';
import { MessageSquareText as AnimatedMessage } from 'pulsoicon-react/icons/message-square-text';
import { MonitorSmartphone as AnimatedMonitor } from 'pulsoicon-react/icons/monitor-smartphone';
import { Network as AnimatedNetwork } from 'pulsoicon-react/icons/network';
import { SearchCode as AnimatedSearchCode } from 'pulsoicon-react/icons/search-code';
import { ShieldCheck as AnimatedShield } from 'pulsoicon-react/icons/shield-check';
import { Smartphone as AnimatedSmartphone } from 'pulsoicon-react/icons/smartphone';
import { TestTube as AnimatedTestTube } from 'pulsoicon-react/icons/test-tube';
import { Workflow as AnimatedWorkflow } from 'pulsoicon-react/icons/workflow';
import { toast } from 'sonner';

import { ChevronRight as AnimatedChevronRight } from '@/components/animate-ui/icons/chevron-right';
import { DataState } from '@/components/common/data-state';
import { AppPageHeader } from '@/components/layout/app-page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ListPagination } from '@/components/ui/list-pagination';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
} from '@/components/ui/select';
import {
    useQuestionBookmarkMutation,
    useQuestionBankSummary,
    useQuestionFilterOptions,
    useQuestions,
    useRandomQuestion,
} from '@/hooks/question-bank';
import { cn } from '@/lib/utils';
import type {
    PublicQuestion,
    QuestionCategory,
    QuestionDifficulty,
    QuestionExperienceLevel,
    QuestionListParams,
    QuestionListSort,
} from '@/types/question-bank';
import { QuestionBrowsingDrawer } from './question-browsing-drawer';
import {
    countAdvancedFilters,
    QuestionFilterDrawer,
    type BookmarkFilter,
} from './question-filter-drawer';
import {
    CATEGORY_LABELS,
    DIFFICULTY_LABELS,
    EXPERIENCE_LABELS,
} from './question-labels';

const PAGE_SIZE = 10;
const ALL = 'ALL';

type FilterState = {
    category: QuestionCategory | typeof ALL;
    difficulty: QuestionDifficulty | typeof ALL;
    experienceLevels: QuestionExperienceLevel[];
    technologies: string[];
    topics: string[];
    targetRoles: string[];
    bookmarkStatus: BookmarkFilter;
    sort: QuestionListSort;
};

const DEFAULT_FILTERS: FilterState = {
    category: ALL,
    difficulty: ALL,
    experienceLevels: [],
    technologies: [],
    topics: [],
    targetRoles: [],
    bookmarkStatus: 'ALL',
    sort: 'NEWEST',
};

const QUESTION_CATEGORY_ICONS = {
    GENERAL: AnimatedListFilter,
    TECHNICAL: AnimatedCode,
    BEHAVIORAL: AnimatedMessage,
    CODING: AnimatedCode,
    SYSTEM_DESIGN: AnimatedLayers,
    PROJECT_EXPERIENCE: AnimatedBriefcase,
} satisfies Record<QuestionCategory, PulsoIcon>;

const QUESTION_ICON_RULES: Array<{
    terms: string[];
    icon: PulsoIcon;
}> = [
    {
        terms: ['http caching', 'cache', 'react performance'],
        icon: AnimatedGauge,
    },
    {
        terms: [
            'api reliability',
            'api contracts',
            'backend concurrency',
            'node.js concurrency',
            'event loop',
            'asynchronous javascript',
        ],
        icon: AnimatedWorkflow,
    },
    {
        terms: [
            'javascript closures',
            'typescript type system',
            'javascript',
            'typescript',
        ],
        icon: AnimatedCodeXml,
    },
    {
        terms: ['database indexes', 'query performance', 'binary search'],
        icon: AnimatedSearchCode,
    },
    {
        terms: ['hash tables', 'algorithm analysis'],
        icon: AnimatedBinary,
    },
    {
        terms: ['ownership and learning', 'ownership', 'learning'],
        icon: AnimatedHeartHandshake,
    },
    {
        terms: ['technical collaboration', 'collaboration', 'teamwork'],
        icon: AnimatedHandshake,
    },
    {
        terms: [
            'postgresql',
            'mysql',
            'database',
            'cơ sở dữ liệu',
            'sql',
            'redis',
            'transaction',
            'index',
        ],
        icon: AnimatedDatabase,
    },
    {
        terms: [
            'algorithm',
            'thuật toán',
            'graph',
            'dijkstra',
            'cấu trúc dữ liệu',
        ],
        icon: AnimatedGitBranch,
    },
    {
        terms: [
            'react',
            'frontend',
            'javascript',
            'typescript',
            'html',
            'css',
            'web',
            'accessibility',
        ],
        icon: AnimatedMonitor,
    },
    {
        terms: [
            'security',
            'bảo mật',
            'oauth',
            'jwt',
            'xss',
            'csrf',
            'injection',
        ],
        icon: AnimatedShield,
    },
    {
        terms: [
            'distributed',
            'phân tán',
            'microservice',
            'system design',
            'thiết kế hệ thống',
            'cqrs',
            'broker',
            'event-driven',
        ],
        icon: AnimatedNetwork,
    },
    {
        terms: ['docker', 'kubernetes', 'cloud', 'aws', 'devops', 'ci/cd'],
        icon: AnimatedCloud,
    },
    {
        terms: ['testing', 'kiểm thử', 'unit test', 'integration test'],
        icon: AnimatedTestTube,
    },
    {
        terms: ['android', 'ios', 'mobile', 'flutter', 'react native'],
        icon: AnimatedSmartphone,
    },
    {
        terms: [
            'machine learning',
            'artificial intelligence',
            'trí tuệ nhân tạo',
            'data engineering',
            'rag',
            'llm',
        ],
        icon: AnimatedBrainCircuit,
    },
    {
        terms: ['embedded', 'iot', 'interrupt', 'volatile', 'firmware'],
        icon: AnimatedCpu,
    },
    {
        terms: ['api', 'backend', 'nestjs', 'node.js', '.net', 'spring'],
        icon: AnimatedBraces,
    },
    {
        terms: ['generative ai', 'ai model', 'prompt engineering'],
        icon: AnimatedBot,
    },
];

export function QuestionBankPage({
    initialSearch = '',
    initialQuestionId = null,
    initialView,
}: {
    initialSearch?: string;
    initialQuestionId?: string | null;
    initialView?: 'topics' | 'bookmarks';
} = {}) {
    const [searchInput, setSearchInput] = useState(initialSearch);
    const debouncedSearch = useDebouncedValue(searchInput.trim(), 350);
    const [filters, setFilters] = useState<FilterState>(() =>
        initialView === 'bookmarks'
            ? { ...DEFAULT_FILTERS, bookmarkStatus: 'BOOKMARKED' }
            : DEFAULT_FILTERS,
    );
    const [page, setPage] = useState(1);
    const [advancedFiltersOpen, setAdvancedFiltersOpen] = useState(
        initialView === 'topics',
    );
    const [showAllFilterChips, setShowAllFilterChips] = useState(false);
    const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(
        initialQuestionId,
    );

    const params = useMemo<QuestionListParams>(
        () => ({
            page,
            limit: PAGE_SIZE,
            sort: filters.sort,
            search: debouncedSearch || undefined,
            category: filters.category === ALL ? undefined : filters.category,
            difficulty:
                filters.difficulty === ALL ? undefined : filters.difficulty,
            experienceLevels: filters.experienceLevels.length
                ? filters.experienceLevels
                : undefined,
            technologies: filters.technologies.length
                ? filters.technologies
                : undefined,
            topics: filters.topics.length ? filters.topics : undefined,
            targetRoles: filters.targetRoles.length
                ? filters.targetRoles
                : undefined,
            ...(filters.bookmarkStatus === 'ALL'
                ? {}
                : {
                      bookmarked: filters.bookmarkStatus === 'BOOKMARKED',
                  }),
        }),
        [debouncedSearch, filters, page],
    );

    const questionsQuery = useQuestions(params);
    const filterOptionsQuery = useQuestionFilterOptions();
    const bookmarkMutation = useQuestionBookmarkMutation();
    const hasFilters =
        Boolean(debouncedSearch) ||
        filters.category !== ALL ||
        filters.difficulty !== ALL ||
        filters.experienceLevels.length > 0 ||
        filters.technologies.length > 0 ||
        filters.topics.length > 0 ||
        filters.targetRoles.length > 0 ||
        filters.bookmarkStatus !== ALL;
    const activeFilterCount = countAdvancedFilters(filters);
    const updateFilter = <Key extends keyof FilterState>(
        key: Key,
        value: FilterState[Key],
    ) => {
        setFilters((current) => ({ ...current, [key]: value }));
        setPage(1);
    };

    const clearFilters = () => {
        setSearchInput('');
        setFilters(DEFAULT_FILTERS);
        setPage(1);
        setShowAllFilterChips(false);
    };

    const filterChips: Array<{
        key: string;
        label: string;
        tone?: 'primary' | 'danger';
        onRemove: () => void;
    }> = [
        ...(debouncedSearch
            ? [
                  {
                      key: 'search',
                      label: debouncedSearch,
                      onRemove: () => {
                          setSearchInput('');
                          setPage(1);
                      },
                  },
              ]
            : []),
        ...(filters.category !== ALL
            ? [
                  {
                      key: 'category',
                      label: CATEGORY_LABELS[filters.category],
                      onRemove: () => updateFilter('category', ALL),
                  },
              ]
            : []),
        ...(filters.difficulty !== ALL
            ? [
                  {
                      key: 'difficulty',
                      label: DIFFICULTY_LABELS[filters.difficulty],
                      tone:
                          filters.difficulty === 'HARD'
                              ? ('danger' as const)
                              : ('primary' as const),
                      onRemove: () => updateFilter('difficulty', ALL),
                  },
              ]
            : []),
        ...filters.experienceLevels.map((level) => ({
            key: `experience-${level}`,
            label: EXPERIENCE_LABELS[level],
            onRemove: () =>
                updateFilter(
                    'experienceLevels',
                    filters.experienceLevels.filter((item) => item !== level),
                ),
        })),
        ...filters.technologies.map((technology) => ({
            key: `technology-${technology}`,
            label:
                filterOptionsQuery.data?.technologies.find(
                    (item) => item.value === technology,
                )?.label ?? technology,
            onRemove: () =>
                updateFilter(
                    'technologies',
                    filters.technologies.filter((item) => item !== technology),
                ),
        })),
        ...filters.topics.map((topic) => ({
            key: `topic-${topic}`,
            label: topic,
            onRemove: () =>
                updateFilter(
                    'topics',
                    filters.topics.filter((item) => item !== topic),
                ),
        })),
        ...filters.targetRoles.map((role) => ({
            key: `role-${role}`,
            label: role,
            onRemove: () =>
                updateFilter(
                    'targetRoles',
                    filters.targetRoles.filter((item) => item !== role),
                ),
        })),
        ...(filters.bookmarkStatus !== ALL
            ? [
                  {
                      key: 'bookmarkStatus',
                      label:
                          filters.bookmarkStatus === 'BOOKMARKED'
                              ? 'Đã lưu'
                              : 'Chưa lưu',
                      onRemove: () => updateFilter('bookmarkStatus', ALL),
                  },
              ]
            : []),
    ];
    const visibleFilterChips = showAllFilterChips
        ? filterChips
        : filterChips.slice(0, 5);
    const latestQuestionId = useRef<string | null>(null);
    const detailReturnRef = useRef<HTMLButtonElement>(null);
    const contentRef = useRef<HTMLDivElement>(null);
    const selectQuestion = (id: string) => {
        latestQuestionId.current = id;
        setSelectedQuestionId(id);
    };
    const handleDetailOpenChange = useCallback((open: boolean) => {
        if (open) return;
        const id = latestQuestionId.current;
        setSelectedQuestionId(null);
        const trigger = Array.from(
            contentRef.current?.querySelectorAll<HTMLButtonElement>(
                '[data-question-trigger]',
            ) ?? [],
        ).find((button) => button.dataset.questionTrigger === id);
        (trigger ?? detailReturnRef.current)?.focus();
    }, []);

    const toggleBookmark = (question: PublicQuestion) => {
        bookmarkMutation.mutate(
            {
                questionId: question.id,
                isBookmarked: question.isBookmarked,
            },
            {
                onSuccess: ({ isBookmarked }) => {
                    toast.success(
                        isBookmarked ? 'Đã lưu câu hỏi.' : 'Đã bỏ lưu câu hỏi.',
                    );
                },
                onError: (error) => {
                    toast.error('Không thể cập nhật câu hỏi đã lưu', {
                        description: error.message,
                    });
                },
            },
        );
    };

    const data = questionsQuery.data;
    const items = data?.items ?? [];
    const lastPage = Math.max(1, data?.pagination.totalPages ?? 1);
    const correctingPage =
        questionsQuery.isSuccess &&
        !questionsQuery.isPlaceholderData &&
        page > lastPage;
    const summaryQuery = useQuestionBankSummary();
    const randomQuestionMutation = useRandomQuestion();

    if (correctingPage) setPage(lastPage);

    return (
        <div className="mx-auto w-full max-w-[1600px] px-4 py-5 sm:px-6 lg:px-8">
            <div ref={contentRef} className="min-w-0">
                <div className="flex min-w-0 flex-col gap-4">
                    <AppPageHeader
                        eyebrow="Thư viện luyện tập"
                        title="Ngân hàng câu hỏi phỏng vấn"
                        description={
                            'Luyện tập với bộ câu hỏi chọn lọc, bám sát thực tế, giúp bạn nâng cao kỹ năng và tự tin hơn trong buổi phỏng vấn.'
                        }
                        className={
                            'min-h-[140px] overflow-hidden rounded-2xl bg-[linear-gradient(105deg,#f3eaff_0%,#f8f3ff_48%,#f6efff_100%)] px-6 py-7 ring-1 ring-violet-100/70 sm:px-8 lg:items-center lg:px-9 xl:min-h-[196px] xl:py-7'
                        }
                        contentClassName="w-full max-w-[570px]"
                        decoration={
                            <div
                                aria-hidden="true"
                                className={cn(
                                    'pointer-events-none absolute right-0 bottom-0 hidden h-full w-[50%] xl:block 2xl:w-[54%]',
                                )}
                            >
                                <Image
                                    src="/images/question-bank/question-bank-hero.png"
                                    alt=""
                                    width={2172}
                                    height={724}
                                    priority
                                    className="h-full w-full object-contain object-right-bottom"
                                />
                            </div>
                        }
                    />

                    <section
                        className="bg-card/90 relative rounded-2xl p-3 shadow-[0_1px_3px_#6a3eab14,0_7px_20px_-12px_#613cb355]"
                        aria-label="Tìm kiếm và lọc câu hỏi"
                    >
                        <div
                            className={cn(
                                'grid gap-2.5 min-[480px]:grid-cols-2 md:grid-cols-3',
                                'xl:grid-cols-[minmax(0,1fr)_190px_180px_170px]',
                            )}
                        >
                            <label
                                className={cn(
                                    'relative block min-w-0 min-[480px]:col-span-2 md:col-span-3',
                                    'xl:col-span-1',
                                )}
                            >
                                <span className="sr-only">Tìm câu hỏi</span>
                                <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-slate-400" />
                                <Input
                                    type="search"
                                    value={searchInput}
                                    maxLength={100}
                                    onChange={(event) => {
                                        setSearchInput(event.target.value);
                                        setPage(1);
                                    }}
                                    placeholder="Tìm theo nội dung, chủ đề hoặc vai trò…"
                                    className="focus-visible:border-primary focus-visible:ring-primary/10 h-11 rounded-[10px] border-[#e2ddf0] bg-white pl-11 text-sm font-semibold shadow-none transition-colors duration-200 focus-visible:ring-3"
                                />
                            </label>
                            <FilterSelect
                                label="Danh mục"
                                icon={Layers3}
                                value={filters.category}
                                onValueChange={(value) =>
                                    updateFilter(
                                        'category',
                                        value as FilterState['category'],
                                    )
                                }
                                options={Object.entries(CATEGORY_LABELS)}
                                toolbar
                            />
                            <FilterSelect
                                label="Độ khó"
                                icon={BarChart3}
                                value={filters.difficulty}
                                onValueChange={(value) =>
                                    updateFilter(
                                        'difficulty',
                                        value as FilterState['difficulty'],
                                    )
                                }
                                options={Object.entries(DIFFICULTY_LABELS)}
                                toolbar
                            />
                            <button
                                type="button"
                                ref={detailReturnRef}
                                aria-label="Bộ lọc"
                                aria-haspopup="dialog"
                                onClick={() => setAdvancedFiltersOpen(true)}
                                className="hover:border-primary/40 hover:text-primary focus-visible:ring-primary/20 border-input bg-card relative flex h-11 cursor-pointer items-center justify-center gap-2 rounded-[10px] border px-4 text-sm font-bold transition-colors focus-visible:ring-3 focus-visible:outline-none min-[480px]:col-span-2 md:col-span-1"
                            >
                                <SlidersHorizontal className="size-4" />
                                Bộ lọc nâng cao
                                {activeFilterCount > 0 ? (
                                    <span className="bg-primary grid size-5 place-items-center rounded-full text-[11px] leading-none font-black text-white">
                                        {activeFilterCount}
                                    </span>
                                ) : null}
                            </button>
                        </div>

                        <QuestionFilterDrawer
                            key={
                                advancedFiltersOpen
                                    ? JSON.stringify({
                                          experienceLevels:
                                              filters.experienceLevels,
                                          technologies: filters.technologies,
                                          topics: filters.topics,
                                          targetRoles: filters.targetRoles,
                                          bookmarkStatus:
                                              filters.bookmarkStatus,
                                      })
                                    : 'closed'
                            }
                            open={advancedFiltersOpen}
                            value={filters}
                            options={filterOptionsQuery.data}
                            optionsLoading={filterOptionsQuery.isLoading}
                            optionsError={filterOptionsQuery.isError}
                            onRetryOptions={() =>
                                void filterOptionsQuery.refetch()
                            }
                            onOpenChange={setAdvancedFiltersOpen}
                            onApply={(nextFilters) => {
                                setFilters((current) => ({
                                    ...current,
                                    ...nextFilters,
                                }));
                                setPage(1);
                            }}
                        />

                        <div
                            className={cn(
                                'grid transition-[grid-template-rows,opacity,margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
                                filterChips.length > 0
                                    ? 'mt-2 grid-rows-[1fr] opacity-100'
                                    : 'grid-rows-[0fr] opacity-0',
                            )}
                            aria-hidden={filterChips.length === 0}
                            inert={filterChips.length > 0 ? undefined : true}
                        >
                            <div
                                className={cn(
                                    'min-h-0',
                                    filterChips.length > 0
                                        ? 'overflow-visible pb-1'
                                        : 'overflow-hidden',
                                )}
                            >
                                <div className="flex flex-wrap items-center gap-2 px-1 pt-1">
                                    <span className="text-[13px] font-semibold text-slate-500">
                                        Đang lọc:
                                    </span>
                                    {visibleFilterChips.map((chip) => (
                                        <FilterChip
                                            key={chip.key}
                                            label={chip.label}
                                            tone={chip.tone}
                                            onRemove={chip.onRemove}
                                        />
                                    ))}
                                    {filterChips.length > 5 ? (
                                        <button
                                            type="button"
                                            className="hover:bg-primary/10 text-primary focus-visible:ring-primary/20 h-7 cursor-pointer rounded-full bg-[#f0e9ff] px-3 text-xs font-bold transition-colors focus-visible:ring-2 focus-visible:outline-none"
                                            onClick={() =>
                                                setShowAllFilterChips(
                                                    (current) => !current,
                                                )
                                            }
                                        >
                                            {showAllFilterChips
                                                ? 'Thu gọn'
                                                : `+${filterChips.length - 5}`}
                                        </button>
                                    ) : null}
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="text-primary hover:bg-primary/5 hover:text-primary h-7 rounded-md px-2 text-xs font-bold"
                                        onClick={clearFilters}
                                    >
                                        <RotateCcw className="size-3.5" />
                                        Xóa tất cả
                                    </Button>
                                </div>
                            </div>
                        </div>
                    </section>

                    <div
                        className={cn(
                            'grid min-w-0 items-start gap-6',
                            '2xl:grid-cols-[minmax(0,1fr)_320px]',
                        )}
                    >
                        <div className="min-w-0 space-y-5">
                            <section className="bg-card overflow-hidden rounded-2xl shadow-[0_1px_3px_#6a3eab14,0_7px_20px_-12px_#613cb355]">
                                <div className="border-primary/10 flex min-h-16 flex-wrap items-center justify-between gap-3 border-b bg-[linear-gradient(90deg,rgba(109,74,255,0.025),transparent_42%)] px-5 py-3 sm:px-6">
                                    <div className="flex items-center gap-2.5">
                                        <ListFilter className="text-primary size-6" />
                                        <h2 className="text-foreground text-lg font-extrabold tracking-tight">
                                            Danh sách câu hỏi{' '}
                                            {data && (
                                                <span className="text-primary tabular-nums">
                                                    ({data.pagination.total})
                                                </span>
                                            )}
                                        </h2>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {questionsQuery.isFetching &&
                                        !questionsQuery.isLoading ? (
                                            <span className="text-primary hidden items-center gap-1.5 text-xs font-semibold sm:flex">
                                                <LoaderCircle className="size-3.5 animate-spin" />
                                                Đang cập nhật
                                            </span>
                                        ) : null}
                                        <div className="w-40">
                                            <FilterSelect
                                                label="Sắp xếp"
                                                value={filters.sort}
                                                includeAll={false}
                                                compact
                                                minimal
                                                onValueChange={(value) =>
                                                    updateFilter(
                                                        'sort',
                                                        value as QuestionListSort,
                                                    )
                                                }
                                                options={[
                                                    ['NEWEST', 'Mới nhất'],
                                                    ['OLDEST', 'Cũ nhất'],
                                                    ['TOPIC_ASC', 'Chủ đề A–Z'],
                                                ]}
                                            />
                                        </div>
                                    </div>
                                </div>

                                {questionsQuery.isLoading || correctingPage ? (
                                    <QuestionListSkeleton />
                                ) : questionsQuery.isError ? (
                                    <DataState
                                        variant="error"
                                        size="compact"
                                        title="Không thể tải ngân hàng câu hỏi"
                                        description="Đã có lỗi khi kết nối tới máy chủ. Vui lòng thử lại."
                                        action={
                                            <Button
                                                type="button"
                                                variant="outline"
                                                onClick={() =>
                                                    void questionsQuery.refetch()
                                                }
                                            >
                                                Thử lại
                                            </Button>
                                        }
                                    />
                                ) : items.length === 0 ? (
                                    filters.bookmarkStatus === 'BOOKMARKED' &&
                                    (summaryQuery.data?.bookmarkedQuestions ===
                                        0 ||
                                        (!params.search &&
                                            !params.category &&
                                            !params.difficulty &&
                                            !params.experienceLevels &&
                                            !params.technologies &&
                                            !params.topics &&
                                            !params.targetRoles)) ? (
                                        <DataState
                                            variant="no-results"
                                            size="compact"
                                            title="Chưa có câu hỏi đã lưu"
                                            description="Lưu những câu bạn muốn xem lại từ danh sách câu hỏi."
                                            action={
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    onClick={() =>
                                                        updateFilter(
                                                            'bookmarkStatus',
                                                            'ALL',
                                                        )
                                                    }
                                                >
                                                    Xem tất cả câu hỏi
                                                </Button>
                                            }
                                        />
                                    ) : hasFilters ? (
                                        <DataState
                                            variant="no-results"
                                            size="compact"
                                            title="Không tìm thấy câu hỏi phù hợp"
                                            description="Hãy thử từ khóa khác hoặc xóa bớt bộ lọc đang áp dụng."
                                            action={
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    onClick={clearFilters}
                                                >
                                                    Xóa bộ lọc
                                                </Button>
                                            }
                                        />
                                    ) : (
                                        <CatalogEmptyState />
                                    )
                                ) : (
                                    <>
                                        <div className="px-3 sm:px-5">
                                            {items.map((question) => (
                                                <QuestionRow
                                                    key={question.id}
                                                    question={question}
                                                    compact={false}
                                                    selected={
                                                        selectedQuestionId ===
                                                        question.id
                                                    }
                                                    bookmarkPending={bookmarkMutation.pendingQuestionIds.has(
                                                        question.id,
                                                    )}
                                                    onOpen={() =>
                                                        selectQuestion(
                                                            question.id,
                                                        )
                                                    }
                                                    onToggleBookmark={() =>
                                                        toggleBookmark(question)
                                                    }
                                                />
                                            ))}
                                        </div>
                                    </>
                                )}
                            </section>

                            {items.length > 0 && !correctingPage ? (
                                <ListPagination
                                    page={data?.pagination.page ?? page}
                                    pageSize={
                                        data?.pagination.limit ?? PAGE_SIZE
                                    }
                                    total={
                                        data?.pagination.total ?? items.length
                                    }
                                    totalPages={
                                        data?.pagination.totalPages ?? 1
                                    }
                                    itemLabel="câu hỏi"
                                    pending={questionsQuery.isFetching}
                                    onPageChange={setPage}
                                    className="px-2 pt-0"
                                />
                            ) : null}
                        </div>

                        <aside
                            className="hidden space-y-4 2xl:block"
                            aria-label="Tổng quan ngân hàng câu hỏi"
                        >
                            <section
                                aria-busy={summaryQuery.isLoading}
                                className="bg-card grid grid-cols-2 overflow-hidden rounded-2xl shadow-[0_1px_3px_#6a3eab14,0_7px_20px_-12px_#613cb355]"
                            >
                                <div className="flex items-center gap-3 p-5">
                                    <BarChart3 className="text-primary size-7" />
                                    <div>
                                        <p className="text-xs font-semibold text-slate-500">
                                            Tổng số câu hỏi
                                        </p>
                                        <strong className="text-2xl font-black tabular-nums">
                                            {summaryQuery.data
                                                ?.totalQuestions ?? '—'}
                                        </strong>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    aria-pressed={
                                        filters.bookmarkStatus === 'BOOKMARKED'
                                    }
                                    onClick={() =>
                                        updateFilter(
                                            'bookmarkStatus',
                                            filters.bookmarkStatus ===
                                                'BOOKMARKED'
                                                ? 'ALL'
                                                : 'BOOKMARKED',
                                        )
                                    }
                                    className="focus-visible:outline-primary flex items-center gap-3 border-l border-violet-100 p-5 text-left hover:bg-violet-50"
                                >
                                    <Bookmark className="text-primary size-7" />
                                    <span>
                                        <span className="block text-xs font-semibold text-slate-500">
                                            Đã lưu
                                        </span>
                                        <strong className="text-2xl font-black tabular-nums">
                                            {summaryQuery.data
                                                ?.bookmarkedQuestions ?? '—'}
                                        </strong>
                                    </span>
                                </button>
                            </section>
                            <section className="rounded-2xl bg-white p-5 shadow-[0_10px_30px_rgba(55,35,110,0.045)] ring-1 ring-violet-100">
                                <h2 className="flex items-center gap-2.5 text-base font-black">
                                    <Layers3 className="text-primary size-5" />
                                    Danh mục nổi bật
                                </h2>
                                <div className="mt-4 divide-y divide-violet-50">
                                    {summaryQuery.data?.featuredCategories.map(
                                        ({ key, label, count }) => (
                                            <div
                                                key={key}
                                                className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                                            >
                                                <span className="flex min-w-0 items-center gap-2.5 text-sm font-bold text-slate-700">
                                                    <span className="bg-primary/10 text-primary grid size-8 shrink-0 place-items-center rounded-lg">
                                                        <BookOpen className="size-4" />
                                                    </span>
                                                    <span className="truncate">
                                                        {label}
                                                    </span>
                                                </span>
                                                <strong className="text-sm text-slate-600 tabular-nums">
                                                    {count}
                                                </strong>
                                            </div>
                                        ),
                                    )}
                                    {summaryQuery.isError ? (
                                        <div
                                            className="flex flex-wrap items-center gap-2"
                                            role="status"
                                        >
                                            <p className="text-muted-foreground text-sm">
                                                Không thể tải thống kê.
                                            </p>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() =>
                                                    void summaryQuery.refetch()
                                                }
                                            >
                                                Tải lại thống kê
                                            </Button>
                                        </div>
                                    ) : (
                                        !summaryQuery.isLoading &&
                                        !summaryQuery.data?.featuredCategories
                                            .length && (
                                            <p className="py-4 text-sm font-medium text-slate-500">
                                                Chưa có dữ liệu danh mục.
                                            </p>
                                        )
                                    )}
                                </div>
                            </section>
                            <Button
                                type="button"
                                className="h-16 w-full justify-between rounded-xl bg-[linear-gradient(100deg,#6d4aff,#8b5cf6)] px-5 text-base font-black shadow-[0_14px_30px_rgba(109,74,255,0.22)] hover:brightness-105"
                                disabled={
                                    randomQuestionMutation.isPending ||
                                    summaryQuery.data?.totalQuestions === 0
                                }
                                onClick={() =>
                                    randomQuestionMutation.mutate(undefined, {
                                        onSuccess: (question) =>
                                            selectQuestion(question.id),
                                        onError: (error) =>
                                            toast.error(
                                                'Không thể chọn câu hỏi ngẫu nhiên',
                                                {
                                                    description: error.message,
                                                },
                                            ),
                                    })
                                }
                            >
                                <span className="flex items-center gap-3">
                                    {randomQuestionMutation.isPending ? (
                                        <LoaderCircle className="size-6 animate-spin" />
                                    ) : (
                                        <Dices className="size-6" />
                                    )}{' '}
                                    Luyện tập ngẫu nhiên
                                </span>
                                <AnimatedChevronRight
                                    size={22}
                                    strokeWidth={2.25}
                                />
                            </Button>
                        </aside>
                    </div>
                </div>
                <AnimatePresence initial={false}>
                    {selectedQuestionId ? (
                        <QuestionBrowsingDrawer
                            questionId={selectedQuestionId}
                            params={params}
                            pendingIds={bookmarkMutation.pendingQuestionIds}
                            onSelect={selectQuestion}
                            onOpenChange={handleDetailOpenChange}
                            onToggleBookmark={toggleBookmark}
                        />
                    ) : null}
                </AnimatePresence>
            </div>
        </div>
    );
}

function FilterSelect({
    label,
    icon: Icon,
    value,
    options,
    includeAll = true,
    compact = false,
    toolbar = false,
    minimal = false,
    onValueChange,
}: {
    label: string;
    icon?: LucideIcon;
    value: string;
    options: Array<[string, string]>;
    includeAll?: boolean;
    compact?: boolean;
    toolbar?: boolean;
    minimal?: boolean;
    onValueChange: (value: string) => void;
}) {
    const selectedLabel =
        value === ALL
            ? label
            : (options.find(([optionValue]) => optionValue === value)?.[1] ??
              label);

    return (
        <Select value={value} onValueChange={onValueChange}>
            <SelectTrigger
                className={cn(
                    'focus:border-primary min-w-0 bg-white font-semibold transition-[border-color,background-color,box-shadow] duration-200',
                    minimal
                        ? 'text-primary hover:bg-primary/[0.06] h-9 rounded-lg border-0 bg-transparent px-2.5 shadow-none'
                        : toolbar
                          ? 'data-[state=open]:border-primary/35 data-[state=open]:bg-primary/[0.05] data-[state=open]:text-primary hover:border-primary/25 hover:text-primary h-11 rounded-[10px] border-[#e2ddf0] bg-white px-4 shadow-none'
                          : compact
                            ? 'h-9 rounded-lg border-slate-200 shadow-none'
                            : 'hover:border-primary/30 h-12 rounded-lg border-[#dcd8e6] bg-white shadow-none',
                )}
                aria-label={label}
            >
                {Icon ? (
                    <Icon className="text-primary size-4.5 shrink-0" />
                ) : null}
                <span className="min-w-0 flex-1 truncate text-left whitespace-nowrap">
                    {selectedLabel}
                </span>
            </SelectTrigger>
            <SelectContent>
                {includeAll ? (
                    <SelectItem value={ALL}>
                        Tất cả {label.toLowerCase()}
                    </SelectItem>
                ) : null}
                {options.map(([optionValue, optionLabel]) => (
                    <SelectItem key={optionValue} value={optionValue}>
                        {optionLabel}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}

function FilterChip({
    label,
    tone = 'primary',
    onRemove,
}: {
    label: string;
    tone?: 'primary' | 'danger';
    onRemove: () => void;
}) {
    return (
        <button
            type="button"
            data-tone={tone}
            className="text-primary focus-visible:ring-primary/20 flex h-7 max-w-56 cursor-pointer items-center gap-1.5 rounded-full bg-[#f0e9ff] px-3 text-[13px] font-medium transition-colors duration-200 hover:bg-[#e6dbff] focus-visible:ring-2 focus-visible:outline-none"
            onClick={onRemove}
            aria-label={`Bỏ bộ lọc ${label}`}
        >
            <span className="truncate">{label}</span>
            <X className="size-3.5 shrink-0" />
        </button>
    );
}

function QuestionRow({
    question,
    bookmarkPending,
    compact,
    selected,
    onOpen,
    onToggleBookmark,
}: {
    question: PublicQuestion;
    bookmarkPending: boolean;
    compact: boolean;
    selected: boolean;
    onOpen: () => void;
    onToggleBookmark: () => void;
}) {
    return (
        <AnimateIcon animateOnHover asChild speed={0.8}>
            <article
                data-icon-trigger
                className={cn(
                    "group hover:bg-primary/[0.028] focus-within:bg-primary/[0.028] relative grid min-h-[86px] grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-2 py-3 transition-[background-color,border-color,box-shadow,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] after:absolute after:right-2 after:bottom-0 after:left-2 after:h-px after:bg-[#e9e6f1] after:content-[''] last:after:hidden sm:grid-cols-[48px_minmax(0,1fr)_auto] sm:gap-3 sm:px-3 sm:after:left-18",
                    compact && 'xl:grid-cols-[minmax(0,1fr)_72px] xl:gap-3',
                    selected &&
                        'bg-primary/[0.045] shadow-[inset_3px_0_0_var(--color-primary)]',
                )}
            >
                <div
                    className={cn(
                        'bg-primary/[0.075] text-primary hidden size-12 shrink-0 items-center justify-center rounded-2xl shadow-[inset_0_0_0_1px_rgba(109,74,255,0.035)] sm:flex',
                        compact && 'xl:hidden',
                    )}
                >
                    <QuestionSemanticIcon question={question} />
                </div>
                <button
                    type="button"
                    aria-current={selected ? 'true' : undefined}
                    data-question-trigger={question.id}
                    className="focus-visible:ring-primary/25 min-w-0 flex-1 cursor-pointer rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-offset-1"
                    onClick={onOpen}
                >
                    <div
                        className={cn(
                            'flex flex-wrap items-center gap-1.5 text-xs font-bold',
                            compact && 'xl:gap-1.5',
                        )}
                    >
                        <span className="bg-primary/[0.08] text-primary max-w-[min(100%,20rem)] truncate rounded-md px-2.5 py-0.5">
                            {question.topic}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-slate-700">
                            {CATEGORY_LABELS[question.category]}
                        </span>
                        <span
                            className={cn(
                                'rounded-md px-2 py-0.5 sm:hidden',
                                compact && 'xl:inline-flex',
                                question.difficulty === 'HARD' &&
                                    'bg-rose-50 text-rose-700',
                                question.difficulty === 'MEDIUM' &&
                                    'bg-amber-50 text-amber-700',
                                question.difficulty === 'EASY' &&
                                    'bg-emerald-50 text-emerald-700',
                            )}
                        >
                            {DIFFICULTY_LABELS[question.difficulty]}
                        </span>
                    </div>
                    <h3
                        className={cn(
                            'mt-1.5 line-clamp-2 text-base leading-[1.45] font-extrabold tracking-[-0.015em] break-words text-slate-950',
                            compact &&
                                'xl:line-clamp-2 xl:text-[15px] xl:leading-[1.45] xl:font-black',
                        )}
                    >
                        {question.content}
                    </h3>
                    <span
                        className={cn(
                            'mt-1 flex min-w-0 items-center gap-1.5 text-[13px] leading-5 font-semibold text-slate-500',
                            compact && 'xl:mt-1.5 xl:text-xs',
                        )}
                    >
                        <BriefcaseBusiness className="size-4 shrink-0" />
                        <span className="truncate">
                            {question.targetRole}
                            {question.experienceLevel
                                ? ` · ${EXPERIENCE_LABELS[question.experienceLevel]}`
                                : ' · Mọi cấp độ'}
                        </span>
                    </span>
                </button>

                <div
                    className={cn(
                        'flex shrink-0 items-center justify-end gap-1 sm:gap-3',
                        compact && 'xl:gap-1',
                    )}
                >
                    <span
                        className={cn(
                            'hidden w-[108px] items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-[13px] font-extrabold whitespace-nowrap sm:flex',
                            compact && 'xl:hidden',
                            question.difficulty === 'HARD' &&
                                'bg-rose-50 text-rose-700',
                            question.difficulty === 'MEDIUM' &&
                                'bg-amber-50 text-amber-700',
                            question.difficulty === 'EASY' &&
                                'bg-emerald-50 text-emerald-700',
                        )}
                    >
                        <BarChart3 className="size-4 shrink-0" />
                        {DIFFICULTY_LABELS[question.difficulty]}
                    </span>
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className={cn(
                            'hover:bg-primary/7 hover:text-primary size-10 rounded-lg text-slate-500 transition-[background-color,color] duration-200',
                            compact && 'xl:size-9',
                            question.isBookmarked && 'text-primary',
                        )}
                        disabled={bookmarkPending}
                        onClick={onToggleBookmark}
                        aria-label={`${question.isBookmarked ? 'Bỏ lưu' : 'Lưu'} câu hỏi: ${question.content}`}
                    >
                        {bookmarkPending ? (
                            <LoaderCircle className="animate-spin" />
                        ) : question.isBookmarked ? (
                            <BookmarkCheck className="fill-violet-100" />
                        ) : (
                            <Bookmark />
                        )}
                    </Button>
                    <AnimatedChevronRight
                        size={22}
                        className={cn(
                            'group-hover:text-primary hidden text-slate-400 transition-colors duration-200 sm:block',
                            compact && 'xl:size-5',
                        )}
                        strokeWidth={2.25}
                        aria-hidden="true"
                    />
                </div>
            </article>
        </AnimateIcon>
    );
}

function QuestionSemanticIcon({ question }: { question: PublicQuestion }) {
    const searchableText = [
        question.topic,
        question.targetRole,
        question.content,
    ]
        .join(' ')
        .toLocaleLowerCase('vi');

    const matchedRule = QUESTION_ICON_RULES.find((rule) =>
        rule.terms.some((term) => searchableText.includes(term)),
    );

    const Icon =
        matchedRule?.icon ?? QUESTION_CATEGORY_ICONS[question.category];

    return <Icon className="size-8" strokeWidth={2} aria-hidden="true" />;
}

function CatalogEmptyState() {
    return (
        <div
            className="flex min-h-[360px] flex-col items-center justify-center px-6 py-10 text-center"
            role="status"
        >
            <div className="relative flex size-16 items-center justify-center rounded-2xl bg-violet-50 text-violet-600 ring-1 ring-violet-100">
                <CircleAlert className="size-7" />
            </div>
            <h2 className="mt-5 text-xl font-black tracking-tight text-slate-950">
                Chưa có câu hỏi được xuất bản
            </h2>
            <p className="mt-2 max-w-lg text-sm leading-6 font-medium text-slate-500">
                Bộ câu hỏi tuyển chọn đang được chuẩn bị. Các câu hỏi đã xuất
                bản sẽ xuất hiện tại đây.
            </p>
        </div>
    );
}

function QuestionListSkeleton() {
    return (
        <div
            className="divide-y divide-slate-100"
            role="status"
            aria-label="Đang tải câu hỏi"
        >
            {Array.from({ length: 5 }, (_, index) => (
                <div key={index} className="px-6 py-5">
                    <div className="h-3 w-44 animate-pulse rounded bg-violet-100" />
                    <div className="mt-3 h-5 w-4/5 animate-pulse rounded bg-slate-100" />
                    <div className="mt-3 h-3 w-56 animate-pulse rounded bg-slate-100" />
                </div>
            ))}
        </div>
    );
}

function useDebouncedValue<T>(value: T, delay: number): T {
    const [debouncedValue, setDebouncedValue] = useState(value);

    useEffect(() => {
        const timeout = window.setTimeout(
            () => setDebouncedValue(value),
            delay,
        );
        return () => window.clearTimeout(timeout);
    }, [delay, value]);

    return debouncedValue;
}
