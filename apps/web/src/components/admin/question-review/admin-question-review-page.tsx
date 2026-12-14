'use client';

import { useEffect, useMemo, useState } from 'react';
import {
    ChevronRight,
    ListChecks,
    RotateCcw,
    Search,
    ShieldCheck,
} from 'lucide-react';

import { AppPageHeader } from '@/components/layout/app-page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ListPagination } from '@/components/ui/list-pagination';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useAdminQuestions } from '@/hooks/admin-question-review';
import { useMe } from '@/hooks/auth/use-me';
import { ApiError } from '@/lib/api-error';
import type {
    AdminQuestionListItem,
    AdminQuestionListParams,
    AdminQuestionSort,
    QuestionPublicationStatus,
    QuestionReviewStatus,
} from '@/types/admin-question-review';
import type {
    QuestionCategory,
    QuestionDifficulty,
} from '@/types/question-bank';
import { AdminQuestionReviewDrawer } from './admin-question-review-drawer';
import {
    ADMIN_CATEGORY_LABELS,
    ADMIN_DIFFICULTY_LABELS,
    PUBLICATION_STATUS_LABELS,
    REVIEW_STATUS_LABELS,
} from './admin-question-labels';

const ALL = 'ALL';
const PAGE_SIZE = 20;

type Filters = {
    topic: string;
    category: QuestionCategory | typeof ALL;
    difficulty: QuestionDifficulty | typeof ALL;
    reviewStatus: QuestionReviewStatus | typeof ALL;
    publicationStatus: QuestionPublicationStatus | typeof ALL;
    sort: AdminQuestionSort;
};

const DEFAULT_FILTERS: Filters = {
    topic: '',
    category: ALL,
    difficulty: ALL,
    reviewStatus: ALL,
    publicationStatus: ALL,
    sort: 'UPDATED_DESC',
};

export function AdminQuestionReviewPage() {
    const me = useMe({ refetchOnMount: false });
    const authorized = me.data?.role === 'ADMIN' && me.data.status === 'ACTIVE';
    const [search, setSearch] = useState('');
    const debouncedSearch = useDebouncedValue(search.trim(), 350);
    const [filters, setFilters] = useState(DEFAULT_FILTERS);
    const [page, setPage] = useState(1);
    const [selectedId, setSelectedId] = useState<string | null>(null);

    const params = useMemo<AdminQuestionListParams>(
        () => ({
            page,
            limit: PAGE_SIZE,
            search: debouncedSearch || undefined,
            topic: filters.topic.trim() || undefined,
            category: valueOrUndefined(filters.category),
            difficulty: valueOrUndefined(filters.difficulty),
            reviewStatus: valueOrUndefined(filters.reviewStatus),
            publicationStatus: valueOrUndefined(filters.publicationStatus),
            sort: filters.sort,
        }),
        [debouncedSearch, filters, page],
    );
    const questions = useAdminQuestions(params, authorized);
    const hasFilters =
        Boolean(debouncedSearch) ||
        Boolean(filters.topic.trim()) ||
        Object.entries(filters).some(
            ([key, value]) => key !== 'sort' && value !== ALL && value !== '',
        );

    const updateFilter = <Key extends keyof Filters>(
        key: Key,
        value: Filters[Key],
    ) => {
        setFilters((current) => ({ ...current, [key]: value }));
        setPage(1);
    };

    const clearFilters = () => {
        setSearch('');
        setFilters(DEFAULT_FILTERS);
        setPage(1);
    };

    const data = questions.data;
    const items = data?.items ?? [];

    return (
        <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-5 overflow-x-clip px-4 py-6 sm:px-6 lg:px-8 lg:py-7">
            <AppPageHeader
                eyebrow="Quản trị nội dung"
                title="Kiểm duyệt câu hỏi"
                description="Đánh giá chất lượng, phê duyệt và xuất bản từng phiên bản câu hỏi."
            />

            <section
                className="rounded-xl border border-violet-100 bg-white p-4 shadow-[0_8px_28px_rgba(76,56,128,0.05)]"
                aria-label="Bộ lọc hàng đợi kiểm duyệt"
            >
                <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-[minmax(260px,1.5fr)_minmax(160px,.8fr)_repeat(4,minmax(145px,.7fr))]">
                    <label className="relative block">
                        <span className="sr-only">Tìm câu hỏi</span>
                        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
                        <Input
                            type="search"
                            maxLength={100}
                            value={search}
                            onChange={(event) => {
                                setSearch(event.target.value);
                                setPage(1);
                            }}
                            placeholder="Tìm nội dung, external key, chủ đề…"
                            className="h-10 rounded-lg pl-9"
                        />
                    </label>
                    <Input
                        value={filters.topic}
                        maxLength={180}
                        onChange={(event) =>
                            updateFilter('topic', event.target.value)
                        }
                        placeholder="Chủ đề hoặc topic key"
                        aria-label="Lọc theo chủ đề"
                        className="h-10 rounded-lg"
                    />
                    <FilterSelect
                        label="Danh mục"
                        value={filters.category}
                        options={Object.entries(ADMIN_CATEGORY_LABELS)}
                        onChange={(value) =>
                            updateFilter(
                                'category',
                                value as Filters['category'],
                            )
                        }
                    />
                    <FilterSelect
                        label="Độ khó"
                        value={filters.difficulty}
                        options={Object.entries(ADMIN_DIFFICULTY_LABELS)}
                        onChange={(value) =>
                            updateFilter(
                                'difficulty',
                                value as Filters['difficulty'],
                            )
                        }
                    />
                    <FilterSelect
                        label="Trạng thái duyệt"
                        value={filters.reviewStatus}
                        options={Object.entries(REVIEW_STATUS_LABELS)}
                        onChange={(value) =>
                            updateFilter(
                                'reviewStatus',
                                value as Filters['reviewStatus'],
                            )
                        }
                    />
                    <FilterSelect
                        label="Xuất bản"
                        value={filters.publicationStatus}
                        options={Object.entries(PUBLICATION_STATUS_LABELS)}
                        onChange={(value) =>
                            updateFilter(
                                'publicationStatus',
                                value as Filters['publicationStatus'],
                            )
                        }
                    />
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                    <FilterSelect
                        label="Sắp xếp"
                        value={filters.sort}
                        includeAll={false}
                        triggerClassName="w-48"
                        options={[
                            ['UPDATED_DESC', 'Cập nhật mới nhất'],
                            ['UPDATED_ASC', 'Cập nhật cũ nhất'],
                            ['CREATED_DESC', 'Tạo mới nhất'],
                            ['EXTERNAL_KEY_ASC', 'External key A–Z'],
                        ]}
                        onChange={(value) =>
                            updateFilter('sort', value as AdminQuestionSort)
                        }
                    />
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={!hasFilters}
                        onClick={clearFilters}
                        className="text-slate-500"
                    >
                        <RotateCcw /> Xóa bộ lọc
                    </Button>
                </div>
            </section>

            <section className="min-h-[470px] min-w-0 overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-[0_8px_28px_rgba(76,56,128,0.045)] max-sm:w-[calc(100vw-2rem)] max-sm:max-w-[calc(100vw-2rem)]">
                <header className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 sm:px-5">
                    <div className="flex items-center gap-2.5">
                        <span className="flex size-8 items-center justify-center rounded-lg bg-violet-50 text-violet-700">
                            <ListChecks className="size-4" />
                        </span>
                        <div>
                            <h2 className="text-sm font-black text-slate-950">
                                Hàng đợi kiểm duyệt
                            </h2>
                            <p className="text-xs font-medium text-slate-500">
                                {data
                                    ? `${data.pagination.total.toLocaleString('vi-VN')} câu hỏi`
                                    : 'Dữ liệu quản trị bảo mật'}
                            </p>
                        </div>
                    </div>
                    <ShieldCheck
                        className="size-4 text-slate-400"
                        aria-label="Khu vực quản trị"
                    />
                </header>

                {questions.isLoading ? (
                    <TableSkeleton />
                ) : questions.isError ? (
                    <InlineState
                        title={
                            questions.error instanceof ApiError &&
                            questions.error.statusCode === 403
                                ? 'Bạn không còn quyền truy cập'
                                : 'Không thể tải hàng đợi kiểm duyệt'
                        }
                        description={
                            questions.error instanceof ApiError &&
                            questions.error.statusCode === 403
                                ? 'Quyền quản trị đã thay đổi. Không có dữ liệu kiểm duyệt nào được hiển thị.'
                                : 'Kiểm tra phiên đăng nhập hoặc thử tải lại dữ liệu.'
                        }
                        action={
                            !(
                                questions.error instanceof ApiError &&
                                questions.error.statusCode === 403
                            ) ? (
                                <Button
                                    variant="outline"
                                    onClick={() => void questions.refetch()}
                                >
                                    Thử lại
                                </Button>
                            ) : undefined
                        }
                    />
                ) : items.length === 0 ? (
                    <InlineState
                        title={
                            hasFilters
                                ? 'Không có kết quả phù hợp'
                                : 'Hàng đợi kiểm duyệt đang trống'
                        }
                        description={
                            hasFilters
                                ? 'Thử điều chỉnh từ khóa hoặc bộ lọc hiện tại.'
                                : 'Chưa có câu hỏi nào trong catalog để kiểm duyệt.'
                        }
                        action={
                            hasFilters ? (
                                <Button
                                    variant="outline"
                                    onClick={clearFilters}
                                >
                                    Xóa bộ lọc
                                </Button>
                            ) : undefined
                        }
                    />
                ) : (
                    <>
                        <div className="divide-y divide-slate-100 md:hidden">
                            {items.map((item) => (
                                <QuestionMobileRow
                                    key={item.id}
                                    item={item}
                                    onOpen={() => setSelectedId(item.id)}
                                />
                            ))}
                        </div>
                        <div className="hidden w-full max-w-full overflow-x-auto overscroll-x-contain md:block">
                            <table className="w-full min-w-[1120px] border-collapse text-left">
                                <thead className="bg-slate-50/80 text-[11px] font-black tracking-wide text-slate-500 uppercase">
                                    <tr>
                                        <th className="w-[38%] px-5 py-3">
                                            Câu hỏi
                                        </th>
                                        <th className="px-3 py-3">Phân loại</th>
                                        <th className="px-3 py-3">
                                            Kiểm duyệt
                                        </th>
                                        <th className="px-3 py-3">Xuất bản</th>
                                        <th className="px-3 py-3">Phiên bản</th>
                                        <th className="px-3 py-3">Cập nhật</th>
                                        <th className="w-14 px-3 py-3">
                                            <span className="sr-only">
                                                Thao tác
                                            </span>
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {items.map((item) => (
                                        <QuestionTableRow
                                            key={item.id}
                                            item={item}
                                            onOpen={() =>
                                                setSelectedId(item.id)
                                            }
                                        />
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <ListPagination
                            page={data?.pagination.page ?? page}
                            pageSize={data?.pagination.limit ?? PAGE_SIZE}
                            total={data?.pagination.total ?? items.length}
                            totalPages={data?.pagination.totalPages ?? 1}
                            itemLabel="câu hỏi"
                            pending={questions.isFetching}
                            onPageChange={setPage}
                            className="border-t border-slate-100 px-5 pb-5"
                        />
                    </>
                )}
            </section>

            <AdminQuestionReviewDrawer
                questionId={selectedId}
                open={Boolean(selectedId)}
                authorized={authorized}
                onOpenChange={(open) => {
                    if (!open) setSelectedId(null);
                }}
            />
        </div>
    );
}

function QuestionMobileRow({
    item,
    onOpen,
}: {
    item: AdminQuestionListItem;
    onOpen: () => void;
}) {
    return (
        <button
            type="button"
            className="block w-full cursor-pointer px-4 py-4 text-left outline-none hover:bg-violet-50/40 focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-inset"
            onClick={onOpen}
        >
            <span className="line-clamp-2 text-sm leading-5 font-extrabold text-slate-950">
                {item.content}
            </span>
            <span className="mt-1.5 block truncate text-xs font-medium text-slate-500">
                {item.primaryTopic?.name ?? item.topic} ·{' '}
                {ADMIN_DIFFICULTY_LABELS[item.difficulty]}
            </span>
            <span className="mt-3 flex flex-wrap items-center gap-2">
                <StatusBadge kind="review" value={item.reviewStatus} />
                <StatusBadge
                    kind="publication"
                    value={item.publicationStatus}
                />
                <span className="ml-auto text-xs font-bold text-slate-400">
                    C{item.contentVersion} · R{item.rubricVersion}
                </span>
            </span>
        </button>
    );
}

function QuestionTableRow({
    item,
    onOpen,
}: {
    item: AdminQuestionListItem;
    onOpen: () => void;
}) {
    return (
        <tr className="group transition-colors hover:bg-violet-50/35">
            <td className="px-5 py-3.5 align-top">
                <button
                    type="button"
                    className="block w-full cursor-pointer text-left outline-none focus-visible:rounded-md focus-visible:ring-2 focus-visible:ring-violet-300"
                    onClick={onOpen}
                >
                    <span className="line-clamp-2 text-sm leading-5 font-bold text-slate-950">
                        {item.content}
                    </span>
                    <span className="mt-1 block truncate text-xs font-medium text-slate-500">
                        {item.primaryTopic?.name ?? item.topic}
                        {item.externalKey ? ` · ${item.externalKey}` : ''}
                    </span>
                </button>
            </td>
            <td className="px-3 py-3.5 align-top text-xs leading-5 font-semibold text-slate-600">
                <span className="block">
                    {ADMIN_CATEGORY_LABELS[item.category]}
                </span>
                <span className="text-slate-400">
                    {ADMIN_DIFFICULTY_LABELS[item.difficulty]}
                </span>
            </td>
            <td className="px-3 py-3.5 align-top">
                <StatusBadge kind="review" value={item.reviewStatus} />
            </td>
            <td className="px-3 py-3.5 align-top">
                <StatusBadge
                    kind="publication"
                    value={item.publicationStatus}
                />
            </td>
            <td className="px-3 py-3.5 align-top text-xs font-bold text-slate-600">
                C{item.contentVersion} · R{item.rubricVersion}
            </td>
            <td className="px-3 py-3.5 align-top text-xs font-medium whitespace-nowrap text-slate-500">
                {formatDate(item.updatedAt)}
            </td>
            <td className="px-3 py-3.5 align-top">
                <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={onOpen}
                    aria-label="Mở kiểm duyệt"
                >
                    <ChevronRight className="transition-transform duration-200 group-hover:translate-x-0.5" />
                </Button>
            </td>
        </tr>
    );
}

export function StatusBadge({
    kind,
    value,
}: {
    kind: 'review' | 'publication';
    value: QuestionReviewStatus | QuestionPublicationStatus;
}) {
    const label =
        kind === 'review'
            ? REVIEW_STATUS_LABELS[value as QuestionReviewStatus]
            : PUBLICATION_STATUS_LABELS[value as QuestionPublicationStatus];
    const style =
        value === 'APPROVED' || value === 'PUBLISHED'
            ? 'bg-emerald-50 text-emerald-700 ring-emerald-100'
            : value === 'IN_REVIEW'
              ? 'bg-blue-50 text-blue-700 ring-blue-100'
              : value === 'CHANGES_REQUESTED'
                ? 'bg-amber-50 text-amber-700 ring-amber-100'
                : value === 'REJECTED' || value === 'ARCHIVED'
                  ? 'bg-rose-50 text-rose-700 ring-rose-100'
                  : 'bg-slate-100 text-slate-600 ring-slate-200';
    return (
        <span
            className={`inline-flex rounded-md px-2 py-1 text-[11px] font-extrabold ring-1 ring-inset ${style}`}
        >
            {label}
        </span>
    );
}

function FilterSelect({
    label,
    value,
    options,
    includeAll = true,
    triggerClassName,
    onChange,
}: {
    label: string;
    value: string;
    options: Array<[string, string]>;
    includeAll?: boolean;
    triggerClassName?: string;
    onChange: (value: string) => void;
}) {
    return (
        <Select value={value} onValueChange={onChange}>
            <SelectTrigger
                className={`h-10 rounded-lg ${triggerClassName ?? ''}`}
                aria-label={label}
            >
                <SelectValue placeholder={label} />
            </SelectTrigger>
            <SelectContent>
                {includeAll ? (
                    <SelectItem value={ALL}>
                        Tất cả {label.toLowerCase()}
                    </SelectItem>
                ) : null}
                {options.map(([key, optionLabel]) => (
                    <SelectItem key={key} value={key}>
                        {optionLabel}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}

function TableSkeleton() {
    return (
        <div
            className="divide-y divide-slate-100"
            role="status"
            aria-label="Đang tải hàng đợi kiểm duyệt"
        >
            {Array.from({ length: 7 }, (_, index) => (
                <div
                    key={index}
                    className="grid grid-cols-[2fr_1fr_1fr_1fr] gap-6 px-5 py-4"
                >
                    <div className="h-4 animate-pulse rounded bg-slate-100" />
                    <div className="h-4 animate-pulse rounded bg-violet-50" />
                    <div className="h-4 animate-pulse rounded bg-slate-100" />
                    <div className="h-4 animate-pulse rounded bg-slate-100" />
                </div>
            ))}
        </div>
    );
}

function InlineState({
    title,
    description,
    action,
}: {
    title: string;
    description: string;
    action?: React.ReactNode;
}) {
    return (
        <div
            className="flex min-h-80 flex-col items-center justify-center px-6 text-center"
            role="status"
        >
            <h2 className="text-lg font-black text-slate-950">{title}</h2>
            <p className="mt-2 max-w-md text-sm leading-6 font-medium text-slate-500">
                {description}
            </p>
            {action ? <div className="mt-5">{action}</div> : null}
        </div>
    );
}

function valueOrUndefined<T extends string>(
    value: T | typeof ALL,
): T | undefined {
    return value === ALL ? undefined : value;
}

export function formatDate(value: string) {
    return new Intl.DateTimeFormat('vi-VN', {
        dateStyle: 'short',
        timeStyle: 'short',
    }).format(new Date(value));
}

function useDebouncedValue<T>(value: T, delay: number): T {
    const [debounced, setDebounced] = useState(value);
    useEffect(() => {
        const timeout = window.setTimeout(() => setDebounced(value), delay);
        return () => window.clearTimeout(timeout);
    }, [delay, value]);
    return debounced;
}
