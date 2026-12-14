'use client';

import Image from 'next/image';
import { createContext, useContext, useMemo, useState } from 'react';
import { Popover } from 'radix-ui';
import {
    AlertCircle,
    Bookmark,
    GraduationCap,
    Leaf,
    ChartNoAxesColumnIncreasing,
    Layers,
    Star,
    Crown,
    UsersRound,
    Monitor,
    Server,
    BriefcaseBusiness,
    Check,
    ChevronDown,
    Code2,
    RotateCcw,
    Search,
    SearchX,
    SlidersHorizontal,
    Tag,
    X,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import type {
    QuestionExperienceLevel,
    QuestionFilterOption,
    QuestionFilterOptions,
} from '@/types/question-bank';
import { EXPERIENCE_LABELS } from './question-labels';

const experienceIcons = {
    INTERN: GraduationCap,
    FRESHER: Leaf,
    JUNIOR: ChartNoAxesColumnIncreasing,
    MIDDLE: Layers,
    SENIOR: Star,
    LEAD: Crown,
};

const PopoverHost = createContext<HTMLDivElement | null>(null);

export type BookmarkFilter = 'ALL' | 'BOOKMARKED';

export type AdvancedQuestionFilters = {
    experienceLevels: QuestionExperienceLevel[];
    technologies: string[];
    topics: string[];
    targetRoles: string[];
    bookmarkStatus: BookmarkFilter;
};

export const DEFAULT_ADVANCED_QUESTION_FILTERS: AdvancedQuestionFilters = {
    experienceLevels: [],
    technologies: [],
    topics: [],
    targetRoles: [],
    bookmarkStatus: 'ALL',
};

export function QuestionFilterDrawer({
    open,
    value,
    options,
    optionsLoading,
    optionsError,
    onRetryOptions,
    onOpenChange,
    onApply,
}: {
    open: boolean;
    value: AdvancedQuestionFilters;
    options?: QuestionFilterOptions;
    optionsLoading: boolean;
    optionsError: boolean;
    onRetryOptions: () => void;
    onOpenChange: (open: boolean) => void;
    onApply: (value: AdvancedQuestionFilters) => void;
}) {
    const [host, setHost] = useState<HTMLDivElement | null>(null);
    const [draft, setDraft] = useState(value);
    const [openCombobox, setOpenCombobox] = useState<string | null>(null);
    const changeCombobox = (id: string, open: boolean) =>
        setOpenCombobox((current) =>
            open ? id : current === id ? null : current,
        );
    const activeCount = countAdvancedFilters(draft);

    const toggle = <Value extends string>(values: Value[], value: Value) =>
        values.includes(value)
            ? values.filter((item) => item !== value)
            : [...values, value];

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <PopoverHost.Provider value={host}>
                <DialogContent
                    aria-describedby="filter-drawer-description"
                    overlayClassName="bg-[rgba(24,16,48,0.28)] backdrop-blur-none"
                    closeButtonClassName="top-5 right-5 size-8 rounded-[9px] border border-[#e7ddf5] bg-white/85 hover:bg-[#f0e9ff] hover:text-primary"
                    className="data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right !top-0 !right-0 !bottom-0 !left-auto flex !h-dvh !max-h-none !w-full !max-w-[480px] !translate-x-0 !translate-y-0 flex-col gap-0 overflow-hidden !rounded-l-2xl !rounded-r-none border-y-0 border-r-0 border-l-[#e8e4f2] bg-white p-0 shadow-[-8px_0_32px_rgba(32,20,70,0.10)] data-[state=closed]:duration-200 data-[state=open]:duration-250 motion-reduce:animate-none max-sm:!max-w-none max-sm:!rounded-none lg:!max-w-[510px] 2xl:!max-w-[540px]"
                >
                    <header className="relative isolate flex min-h-[100px] shrink-0 items-center overflow-hidden border-b border-[#eae2f7] bg-[linear-gradient(110deg,#f6f0ff,#faf7ff_48%,#f0e8ff)] px-4 py-5 pr-14 sm:px-6 sm:pr-16">
                        <svg
                            aria-hidden="true"
                            viewBox="0 0 260 110"
                            className="pointer-events-none absolute right-0 bottom-0 -z-10 w-2/5"
                        >
                            <circle cx="170" cy="100" r="80" fill="#eee6fc" />
                            <circle cx="76" cy="118" r="54" fill="#e8ddfb" />
                            <circle
                                cx="214"
                                cy="125"
                                r="66"
                                fill="#e2d5fa"
                                opacity=".65"
                            />
                            <circle cx="260" cy="112" r="47" fill="#e8ddfb" />
                        </svg>
                        <div className="flex items-center gap-3">
                            <span className="grid size-[46px] shrink-0 place-items-center rounded-[13px] bg-[#e9ddfd]">
                                <SlidersHorizontal
                                    className="size-6 shrink-0 text-[#7447f5]"
                                    strokeWidth={2}
                                />
                            </span>
                            <div>
                                <DialogTitle className="text-[22px] tracking-[-0.025em]">
                                    Bộ lọc nâng cao
                                </DialogTitle>
                                <DialogDescription
                                    id="filter-drawer-description"
                                    className="mt-1 text-[13px]"
                                >
                                    Tùy chỉnh bộ lọc để tìm đúng câu hỏi bạn
                                    cần.
                                </DialogDescription>
                            </div>
                        </div>
                    </header>

                    <div className="scrollbar-primary min-h-0 flex-1 space-y-[26px] overflow-x-hidden overflow-y-auto overscroll-contain bg-[#fdfcff] p-4 sm:p-6">
                        <FilterSection
                            icon={BriefcaseBusiness}
                            title="Kinh nghiệm"
                            selectedCount={draft.experienceLevels.length}
                            onClear={() =>
                                setDraft((current) => ({
                                    ...current,
                                    experienceLevels: [],
                                }))
                            }
                        >
                            <div className="grid grid-cols-2 gap-2.5 min-[440px]:grid-cols-3">
                                {Object.entries(EXPERIENCE_LABELS).map(
                                    ([level, label]) => {
                                        const selected =
                                            draft.experienceLevels.includes(
                                                level as QuestionExperienceLevel,
                                            );
                                        const Icon =
                                            experienceIcons[
                                                level as QuestionExperienceLevel
                                            ];
                                        return (
                                            <button
                                                key={level}
                                                type="button"
                                                role="checkbox"
                                                aria-checked={selected}
                                                onClick={() =>
                                                    setDraft((current) => ({
                                                        ...current,
                                                        experienceLevels:
                                                            toggle(
                                                                current.experienceLevels,
                                                                level as QuestionExperienceLevel,
                                                            ),
                                                    }))
                                                }
                                                className="focus-visible:outline-primary aria-checked:text-primary flex min-h-11 items-center gap-2 rounded-[10px] border border-[#e2ddf0] bg-white px-2.5 text-left text-[13px] font-medium text-slate-700 hover:border-[#cdbaf1] aria-checked:border-[#cdbaf1] aria-checked:bg-[#f0e9ff]"
                                            >
                                                <Icon
                                                    aria-hidden
                                                    className="text-primary size-[18px] shrink-0"
                                                />
                                                <span className="flex-1">
                                                    {label}
                                                </span>
                                                <CheckBoxMark
                                                    checked={selected}
                                                />
                                            </button>
                                        );
                                    },
                                )}
                            </div>
                        </FilterSection>

                        <div className="space-y-[26px]">
                            <FilterSection
                                icon={Code2}
                                title="Công nghệ"
                                selectedCount={draft.technologies.length}
                                onClear={() =>
                                    setDraft((current) => ({
                                        ...current,
                                        technologies: [],
                                    }))
                                }
                            >
                                <MultiSelectCombobox
                                    id="technologies"
                                    placeholder="Chọn công nghệ..."
                                    searchPlaceholder="Tìm kiếm công nghệ..."
                                    emptyMessage="Không tìm thấy công nghệ phù hợp"
                                    values={draft.technologies}
                                    options={options?.technologies ?? []}
                                    loading={optionsLoading}
                                    error={optionsError}
                                    open={openCombobox === 'technologies'}
                                    onOpenChange={(next) =>
                                        changeCombobox('technologies', next)
                                    }
                                    onRetry={onRetryOptions}
                                    showTechnologyIcons
                                    onChange={(technologies) =>
                                        setDraft((current) => ({
                                            ...current,
                                            technologies,
                                        }))
                                    }
                                />
                            </FilterSection>

                            <FilterSection
                                icon={Tag}
                                title="Chủ đề"

                                selectedCount={draft.topics.length}
                                onClear={() =>
                                    setDraft((current) => ({
                                        ...current,
                                        topics: [],
                                    }))
                                }
                            >
                                <MultiSelectCombobox
                                    id="topics"
                                    placeholder="Chọn chủ đề..."
                                    searchPlaceholder="Tìm kiếm chủ đề..."
                                    emptyMessage="Không tìm thấy chủ đề phù hợp"
                                    values={draft.topics}
                                    options={options?.topics ?? []}
                                    loading={optionsLoading}
                                    error={optionsError}
                                    open={openCombobox === 'topics'}
                                    onOpenChange={(next) =>
                                        changeCombobox('topics', next)
                                    }
                                    onRetry={onRetryOptions}
                                    onChange={(topics) =>
                                        setDraft((current) => ({
                                            ...current,
                                            topics,
                                        }))
                                    }
                                />
                            </FilterSection>

                            <FilterSection
                                icon={UsersRound}
                                title="Vai trò"

                                selectedCount={draft.targetRoles.length}
                                onClear={() =>
                                    setDraft((current) => ({
                                        ...current,
                                        targetRoles: [],
                                    }))
                                }
                            >
                                <MultiSelectCombobox
                                    id="roles"
                                    placeholder="Chọn vai trò..."
                                    searchPlaceholder="Tìm kiếm vai trò..."
                                    emptyMessage="Không tìm thấy vai trò phù hợp"
                                    values={draft.targetRoles}
                                    options={options?.targetRoles ?? []}
                                    loading={optionsLoading}
                                    error={optionsError}
                                    open={openCombobox === 'roles'}
                                    onOpenChange={(next) =>
                                        changeCombobox('roles', next)
                                    }
                                    onRetry={onRetryOptions}
                                    onChange={(targetRoles) =>
                                        setDraft((current) => ({
                                            ...current,
                                            targetRoles,
                                        }))
                                    }
                                />
                            </FilterSection>
                        </div>

                        <FilterSection
                            icon={Bookmark}
                            title="Trạng thái"
                            selectedCount={
                                draft.bookmarkStatus === 'ALL' ? 0 : 1
                            }
                            onClear={() =>
                                setDraft((current) => ({
                                    ...current,
                                    bookmarkStatus: 'ALL',
                                }))
                            }
                        >
                            <div
                                role="radiogroup"
                                aria-label="Trạng thái"
                                className="grid grid-cols-2 gap-2.5"
                            >
                                {(
                                    [
                                        ['ALL', 'Tất cả'],
                                        ['BOOKMARKED', 'Đã lưu'],
                                    ] as const
                                ).map(([status, label]) => {
                                    const selected =
                                        draft.bookmarkStatus === status;
                                    return (
                                        <button
                                            key={status}
                                            type="button"
                                            role="radio"
                                            aria-label={label}
                                            aria-checked={selected}
                                            onClick={() =>
                                                setDraft((current) => ({
                                                    ...current,
                                                    bookmarkStatus: status,
                                                }))
                                            }
                                            className={cn(
                                                'focus-visible:outline-primary flex min-h-[70px] items-center gap-2 rounded-[11px] border px-2.5 text-left',
                                                selected
                                                    ? 'border-[#b79af8] bg-[#f1ebff]'
                                                    : 'border-[#e2ddf0] bg-white hover:border-[#cdbaf1]',
                                            )}
                                        >
                                            <span
                                                aria-hidden
                                                className={cn(
                                                    'grid size-4 shrink-0 place-items-center rounded-full border',
                                                    selected
                                                        ? 'border-primary'
                                                        : 'border-slate-400',
                                                )}
                                            >
                                                {selected && (
                                                    <span className="bg-primary size-2 rounded-full" />
                                                )}
                                            </span>
                                            {status === 'ALL' ? (
                                                <Layers className="text-primary hidden size-5 shrink-0 min-[400px]:block" />
                                            ) : (
                                                <Bookmark className="text-primary hidden size-5 shrink-0 min-[400px]:block" />
                                            )}
                                            <span className="min-w-0">
                                                <strong className="block text-[13px]">
                                                    {label}
                                                </strong>
                                                <span className="block text-[11px] leading-snug text-slate-600">
                                                    {status === 'ALL'
                                                        ? 'Hiển thị mọi câu hỏi'
                                                        : 'Chỉ các câu hỏi đã lưu'}
                                                </span>
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </FilterSection>
                    </div>

                    <footer className="shrink-0 border-t border-[#dce0e8] bg-white px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <Button
                                type="button"
                                variant="outline"
                                disabled={activeCount === 0}
                                className="hover:bg-primary/5 hover:text-primary h-11 !rounded-[9px] !border-[#e2ddf0] px-3 font-semibold text-slate-600"
                                onClick={() =>
                                    setDraft(DEFAULT_ADVANCED_QUESTION_FILTERS)
                                }
                            >
                                <RotateCcw className="size-4" /> Đặt lại
                            </Button>
                            <span
                                aria-live="polite"
                                className="order-first basis-full text-xs text-slate-600 min-[520px]:order-none min-[520px]:basis-auto"
                            >
                                {activeCount
                                    ? `${activeCount} điều kiện đã chọn`
                                    : 'Chưa chọn bộ lọc'}
                            </span>
                            <Button
                                type="button"
                                className="h-11 !rounded-[10px] bg-[linear-gradient(145deg,#8255f8,#7447f5_50%,#6533e9)] px-5 font-bold shadow-none hover:brightness-95"
                                onClick={() => {
                                    onApply(draft);
                                    onOpenChange(false);
                                }}
                            >
                                <SlidersHorizontal className="size-4" />
                                Áp dụng bộ lọc
                                {activeCount ? ` (${activeCount})` : ''}
                            </Button>
                        </div>
                    </footer>
                    <div ref={setHost} />
                </DialogContent>
            </PopoverHost.Provider>
        </Dialog>
    );
}

function FilterSection({
    icon: Icon,
    title,
    selectedCount,
    onClear,
    children,
}: {
    icon: typeof Tag;
    title: string;
    selectedCount: number;
    onClear: () => void;
    children: React.ReactNode;
}) {
    return (
        <section>
            <div className="mb-3 flex min-h-5 flex-wrap items-center gap-2">
                <Icon
                    className="size-[18px] shrink-0 text-[#7447f5]"
                    strokeWidth={1.9}
                />
                <h3 className="text-[15px] font-bold text-[#111827]">
                    {title}
                </h3>
                {selectedCount > 0 && (
                    <span className="text-primary rounded-full bg-[#f0e8ff] px-2.5 py-1 text-[11px] font-medium">
                        {selectedCount} đã chọn
                    </span>
                )}
                {selectedCount > 0 && (
                    <button
                        type="button"
                        onClick={onClear}
                        aria-label={`Xóa bộ lọc ${title.toLowerCase()}`}
                        className="ml-auto cursor-pointer rounded px-1.5 py-1 text-xs font-semibold text-slate-400 hover:bg-[#f7f4fd] hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-[#7447f5]/20 focus-visible:outline-none"
                    >
                        Xóa
                    </button>
                )}
            </div>
            {children}
        </section>
    );
}

function MultiSelectCombobox({
    id,
    placeholder,
    searchPlaceholder,
    emptyMessage,
    values,
    options,
    loading,
    error,
    open,
    onOpenChange,
    onRetry,
    onChange,
    showTechnologyIcons = false,
}: {
    id: string;
    placeholder: string;
    searchPlaceholder: string;
    emptyMessage: string;
    values: string[];
    options: QuestionFilterOption[];
    loading: boolean;
    error: boolean;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onRetry: () => void;
    onChange: (values: string[]) => void;
    showTechnologyIcons?: boolean;
}) {
    const host = useContext(PopoverHost);
    const [search, setSearch] = useState('');
    const filtered = useMemo(() => {
        const query = normalize(search);
        return query
            ? options.filter((option) =>
                  normalize(option.label).includes(query),
              )
            : options;
    }, [options, search]);
    const selectedOptions = values.map(
        (value) =>
            options.find((option) => option.value === value) ?? {
                value,
                label: value,
            },
    );
    const visibleSelected = selectedOptions.slice(0, 2);
    const isRole = id === 'roles';
    const quickOptions = [...options]
        .sort((a, b) => quickPriority(a.label) - quickPriority(b.label))
        .slice(0, isRole ? 3 : showTechnologyIcons ? 5 : 4);

    const toggle = (value: string) =>
        onChange(
            values.includes(value)
                ? values.filter((item) => item !== value)
                : [...values, value],
        );

    return (
        <>
            <Popover.Root
                open={open}
                onOpenChange={(next) => {
                    setSearch('');
                    onOpenChange(next);
                }}
            >
                <Popover.Trigger asChild>
                    <button
                        type="button"
                        role="combobox"
                        id={`question-filter-${id}`}
                        aria-label={placeholder}
                        aria-expanded={open}
                        aria-controls={`${id}-options`}
                        className={cn(
                            'flex min-h-11 w-full items-center gap-1.5 rounded-[10px] border bg-white px-2.5 py-1.5 text-left transition-[border-color,box-shadow] outline-none',
                            open
                                ? 'border-primary'
                                : 'border-[#e2ddf0] hover:border-[#cdbaf1]',
                        )}
                    >
                        <span className="flex min-w-0 flex-1 flex-wrap gap-1.5 overflow-hidden">
                            {visibleSelected.length ? (
                                visibleSelected.map((option) => (
                                    <span
                                        key={option.value}
                                        className="flex h-6 max-w-[160px] items-center gap-1 rounded-full bg-[#ede5ff] px-2 text-xs font-medium text-slate-800"
                                    >
                                        {showTechnologyIcons && (
                                            <TechnologyIcon
                                                label={option.label}
                                                value={option.value}
                                            />
                                        )}
                                        <span className="truncate">
                                            {option.label}
                                        </span>
                                        <span
                                            role="button"
                                            tabIndex={0}
                                            aria-label={`Bỏ chọn ${option.label}`}
                                            onClick={(event) => {
                                                event.stopPropagation();
                                                toggle(option.value);
                                            }}
                                            onKeyDown={(event) => {
                                                if (
                                                    event.key === 'Enter' ||
                                                    event.key === ' '
                                                ) {
                                                    event.preventDefault();
                                                    event.stopPropagation();
                                                    toggle(option.value);
                                                }
                                            }}
                                            className="grid size-4 shrink-0 place-items-center rounded hover:bg-slate-300"
                                        >
                                            <X className="size-3" />
                                        </span>
                                    </span>
                                ))
                            ) : (
                                <span className="flex items-center gap-2 px-0.5 text-sm text-slate-500">
                                    {isRole && (
                                        <Search
                                            aria-hidden
                                            className="size-4"
                                        />
                                    )}
                                    {isRole
                                        ? 'Tìm kiếm vai trò...'
                                        : placeholder}
                                </span>
                            )}
                            {selectedOptions.length > 2 && (
                                <span className="flex h-6 items-center rounded-full bg-[#ede5ff] px-2 text-xs font-semibold text-slate-800">
                                    +{selectedOptions.length - 2}
                                </span>
                            )}
                        </span>
                        <ChevronDown
                            className={cn(
                                'size-4 shrink-0 text-slate-500 transition-transform duration-150',
                                open && 'rotate-180',
                            )}
                        />
                    </button>
                </Popover.Trigger>
                <Popover.Portal container={host}>
                    <Popover.Content
                        align="start"
                        sideOffset={6}
                        collisionPadding={12}
                        className="z-[70] flex max-h-[var(--radix-popover-content-available-height)] w-[var(--radix-popover-trigger-width)] flex-col overflow-hidden rounded-xl border border-[#ded7ef] bg-white shadow-[0_6px_18px_rgba(38,24,74,0.12)] outline-none"
                    >
                        <div className="shrink-0 border-b border-[#dce0e8] p-2.5">
                            <div className="flex h-9 items-center gap-2 rounded-lg border border-transparent bg-[#f8f7fc] px-2.5 focus-within:border-[#cdbaf1] focus-within:bg-white">
                                <Search className="size-4 text-[#94a3b8]" />
                                <input
                                    autoFocus
                                    value={search}
                                    onChange={(event) =>
                                        setSearch(event.target.value)
                                    }
                                    placeholder={searchPlaceholder}
                                    className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-[#94a3b8]"
                                />
                                {search && (
                                    <button
                                        type="button"
                                        aria-label="Xóa từ khóa tìm kiếm"
                                        onClick={() => setSearch('')}
                                        className="grid size-6 place-items-center rounded text-slate-400 hover:bg-[#f0e9ff] hover:text-slate-800"
                                    >
                                        <X className="size-3.5" />
                                    </button>
                                )}
                            </div>
                        </div>
                        <div
                            id={`${id}-options`}
                            role="listbox"
                            aria-multiselectable="true"
                            className="scrollbar-primary max-h-[260px] min-h-0 overflow-y-auto overscroll-contain p-1.5"
                        >
                            {loading ? (
                                <LoadingOptions />
                            ) : error ? (
                                <div className="grid place-items-center px-3 py-6 text-center">
                                    <AlertCircle className="mb-2 size-5 text-rose-400" />
                                    <p className="text-sm font-semibold text-slate-700">
                                        Không thể tải danh sách.
                                    </p>
                                    <button
                                        type="button"
                                        onClick={onRetry}
                                        className="mt-2 text-xs font-bold text-slate-800"
                                    >
                                        Thử lại
                                    </button>
                                </div>
                            ) : filtered.length ? (
                                filtered.map((option) => {
                                    const selected = values.includes(
                                        option.value,
                                    );
                                    return (
                                        <button
                                            key={option.value}
                                            type="button"
                                            role="option"
                                            aria-selected={selected}
                                            onClick={() => toggle(option.value)}
                                            className={cn(
                                                'flex min-h-8 w-full items-center gap-2.5 rounded-[7px] px-2.5 py-1.5 text-left text-[13px] font-medium transition-colors',
                                                selected
                                                    ? 'bg-[#f1ebff] text-slate-800'
                                                    : 'text-slate-700 hover:bg-[#f7f4fd]',
                                            )}
                                        >
                                            <CheckBoxMark checked={selected} />
                                            {showTechnologyIcons && (
                                                <TechnologyIcon
                                                    label={option.label}
                                                    value={option.value}
                                                />
                                            )}
                                            <span className="min-w-0 flex-1 leading-5 break-words">
                                                {option.label}
                                            </span>
                                        </button>
                                    );
                                })
                            ) : (
                                <div className="grid place-items-center px-3 py-6 text-center">
                                    <SearchX className="mb-2 size-6 text-slate-300" />
                                    <p className="text-sm font-semibold text-slate-600">
                                        {emptyMessage}
                                    </p>
                                    <p className="mt-1 text-xs text-slate-400">
                                        Thử tìm kiếm bằng từ khóa khác.
                                    </p>
                                </div>
                            )}
                        </div>
                    </Popover.Content>
                </Popover.Portal>
            </Popover.Root>
            {quickOptions.length > 0 && (
                <div className="mt-2.5 flex min-w-0 flex-wrap items-center gap-1.5">
                    {!isRole && (
                        <span className="mr-0.5 shrink-0 text-xs whitespace-nowrap text-slate-600">
                            Chọn nhanh:
                        </span>
                    )}
                    {quickOptions.map((option) => {
                        const role = normalize(option.label);
                        const RoleIcon = role.includes('frontend')
                            ? Monitor
                            : role.includes('backend')
                              ? Server
                              : Layers;
                        return (
                            <button
                                key={option.value}
                                type="button"
                                title={option.label}
                                aria-pressed={values.includes(option.value)}
                                onClick={() => toggle(option.value)}
                                className={cn(
                                    'hover:border-primary/45 focus-visible:outline-primary aria-pressed:text-primary inline-flex min-w-0 items-center gap-1 border border-[#e4ddf0] px-1.5 text-left text-xs font-medium text-slate-700 transition-colors aria-pressed:border-[#cdbaf1] aria-pressed:bg-[#f0e9ff] sm:px-2 [&>img]:size-3.5',
                                    isRole
                                        ? 'min-h-8 max-w-full rounded-lg bg-white py-1.5'
                                        : 'min-h-7 rounded-full bg-[#faf7ff] py-1',
                                )}
                            >
                                {showTechnologyIcons && (
                                    <TechnologyIcon
                                        label={option.label}
                                        value={option.value}
                                    />
                                )}
                                {isRole && (
                                    <RoleIcon
                                        aria-hidden
                                        className="text-primary size-4 shrink-0"
                                    />
                                )}
                                <span className="min-w-0 wrap-anywhere">
                                    {option.label}
                                </span>
                                {isRole && (
                                    <span className="ml-auto hidden shrink-0 min-[480px]:inline-flex">
                                        <CheckBoxMark
                                            checked={values.includes(
                                                option.value,
                                            )}
                                        />
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>
            )}
        </>
    );
}

const quickTerms = [
    'react',
    'next.js',
    'typescript',
    'node.js',
    'nestjs',
    'system design',
    'database',
    'concurrency',
    'architecture',
    'frontend',
    'backend',
    'fullstack',
];

function quickPriority(label: string) {
    const index = quickTerms.findIndex((term) =>
        normalize(label).includes(term),
    );
    return index < 0 ? quickTerms.length : index;
}

function CheckBoxMark({ checked }: { checked: boolean }) {
    return (
        <span
            aria-hidden="true"
            className={cn(
                'grid size-4 shrink-0 place-items-center rounded-[4px] border-[1.5px] transition-colors duration-150',
                checked
                    ? 'border-[#7447f5] bg-[#7447f5] text-white'
                    : 'border-[#c8c3d9] bg-white text-transparent',
            )}
        >
            <Check className="size-3" strokeWidth={2.6} />
        </span>
    );
}

function LoadingOptions() {
    return (
        <div className="space-y-1" aria-label="Đang tải lựa chọn">
            {[54, 72, 61, 80, 66].map((width) => (
                <div
                    key={width}
                    className="flex h-10 items-center gap-2.5 px-2.5"
                >
                    <span className="size-4 rounded bg-slate-100" />
                    <span
                        className="h-3 rounded bg-slate-100"
                        style={{ width: `${width}%` }}
                    />
                </div>
            ))}
        </div>
    );
}

const TECH_ICON_RULES: Array<[string[], string]> = [
    [['react'], 'react'],
    [['next'], 'nextjs'],
    [['typescript'], 'typescript'],
    [['javascript'], 'javascript'],
    [['postgres'], 'postgresql'],
    [['node'], 'nodejs'],
    [['nest'], 'nestjs'],
    [['spring'], 'spring-boot'],
    [['docker'], 'docker'],
    [['kubernetes'], 'kubernetes'],
    [['redis'], 'redis'],
    [['graphql'], 'graphql'],
    [['angular'], 'angular'],
    [['vue'], 'vue'],
    [['python'], 'python'],
    [['java'], 'java'],
    [['.net', 'dotnet'], 'dotnet'],
];

const TECHNOLOGY_ICON_BY_CODE = new Map([
    ['cpp', 'cplusplus'],
    ['flutter', 'flutter'],
    ['git', 'git'],
    ['go', 'go'],
    ['kotlin', 'kotlin'],
    ['rust', 'rust'],
]);

function TechnologyIcon({ label, value }: { label: string; value: string }) {
    const haystack = `${label} ${value}`.toLowerCase();
    const slug =
        TECHNOLOGY_ICON_BY_CODE.get(value) ??
        TECH_ICON_RULES.find(([terms]) =>
            terms.some((term) => haystack.includes(term)),
        )?.[1];
    return slug ? (
        <Image
            src={`/icons/skills/${slug}.svg`}
            alt=""
            width={18}
            height={18}
            className="size-[18px] shrink-0 object-contain"
        />
    ) : (
        <Code2 className="size-[18px] shrink-0 text-slate-400" />
    );
}

function normalize(value: string) {
    return value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLocaleLowerCase('vi')
        .trim();
}

export function countAdvancedFilters(value: AdvancedQuestionFilters) {
    return (
        value.experienceLevels.length +
        value.technologies.length +
        value.topics.length +
        value.targetRoles.length +
        (value.bookmarkStatus === 'ALL' ? 0 : 1)
    );
}
