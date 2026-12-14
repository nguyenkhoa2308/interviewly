'use client';

import { DIFFICULTY_LABELS } from './question-labels';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ChevronLeft, ChevronRight, Folder } from 'lucide-react';
import { AnimateIcon } from '@animate-ui/react/icons';
import { ChevronLeft as AnimatedChevronLeft } from '@/components/animate-ui/icons/chevron-left';
import { ChevronRight as AnimatedChevronRight } from '@/components/animate-ui/icons/chevron-right';
import { List as AnimatedList } from '@/components/animate-ui/icons/list';
import { Button } from '@/components/ui/button';
import { useQuestions } from '@/hooks/question-bank';
import { questionBankKeys } from '@/hooks/question-bank/question-bank-keys';
import { cn } from '@/lib/utils';
import { getQuestions } from '@/services/question-bank.service';
import type { PublicQuestion, QuestionListParams } from '@/types/question-bank';
import { QuestionDetailPanel } from './question-detail-dialog';

const QUESTION_STEP_BUTTON =
    'grid h-[34px] w-10 shrink-0 place-items-center rounded-[10px] transition-[background-color,box-shadow,filter] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:text-primary/40 motion-reduce:transition-none';

export function QuestionBrowsingDrawer({
    questionId,
    params,
    pendingIds,
    onSelect,
    onOpenChange,
    onToggleBookmark,
}: {
    questionId: string;
    params: QuestionListParams;
    pendingIds: ReadonlySet<string>;
    onSelect: (id: string) => void;
    onOpenChange: (open: boolean) => void;
    onToggleBookmark: (question: PublicQuestion) => void;
}) {
    const [questionPage, setQuestionPage] = useState(params.page);
    const [listPage, setListPage] = useState(params.page);
    const [showList, setShowList] = useState(false);
    const [pageStepStatus, setPageStepStatus] = useState<
        'loading' | 'error' | null
    >(null);
    const pageStepRequest = useRef<symbol | null>(null);
    const listToggleRef = useRef<HTMLButtonElement>(null);
    const cache = useQueryClient();
    const page = showList ? listPage : questionPage;
    const query = useQuestions({ ...params, page });
    const result =
        !query.isPlaceholderData && query.data?.pagination.page === page
            ? query.data
            : undefined;
    const items = result?.items ?? [];
    const index = items.findIndex((item) => item.id === questionId);
    const previous = index > 0 ? items[index - 1] : undefined;
    const next = index >= 0 ? items[index + 1] : undefined;
    const totalPages = query.data?.pagination.totalPages ?? 0;
    const canGoPrevious = index >= 0 && (!!previous || page > 1);
    const canGoNext = index >= 0 && (!!next || page < totalPages);
    const stepping = pageStepStatus === 'loading';

    useEffect(
        () => () => {
            pageStepRequest.current = null;
        },
        [],
    );
    const handleOpenChange = useCallback(
        (open: boolean) => {
            if (!open) pageStepRequest.current = null;
            onOpenChange(open);
        },
        [onOpenChange],
    );

    async function step(direction: -1 | 1) {
        if (
            pageStepRequest.current ||
            (direction === -1 ? !canGoPrevious : !canGoNext)
        )
            return;

        const adjacent = direction === -1 ? previous : next;
        if (adjacent) {
            setPageStepStatus(null);
            onSelect(adjacent.id);
            return;
        }

        const request = Symbol();
        pageStepRequest.current = request;
        setPageStepStatus('loading');
        const nextParams = { ...params, page: questionPage + direction };
        try {
            const nextPage = await cache.fetchQuery({
                queryKey: questionBankKeys.list(nextParams),
                queryFn: () => getQuestions(nextParams),
                meta: { requiresAuth: true },
            });
            if (pageStepRequest.current !== request) return;

            const target =
                direction === -1 ? nextPage.items.at(-1) : nextPage.items[0];
            if (target && nextPage.pagination.page === nextParams.page) {
                setQuestionPage(nextParams.page);
                onSelect(target.id);
                setPageStepStatus(null);
            } else {
                setPageStepStatus('error');
            }
        } catch {
            if (pageStepRequest.current === request) setPageStepStatus('error');
        } finally {
            if (pageStepRequest.current === request)
                pageStepRequest.current = null;
        }
    }

    return (
        <QuestionDetailPanel
            questionId={questionId}
            open
            restoreFocus={false}
            bookmarkPending={pendingIds.has(questionId)}
            onOpenChange={handleOpenChange}
            onToggleBookmark={onToggleBookmark}
            onKeyDown={(event) => {
                if (
                    showList ||
                    event.defaultPrevented ||
                    event.isComposing ||
                    event.altKey ||
                    event.ctrlKey ||
                    event.metaKey ||
                    event.shiftKey ||
                    (event.target instanceof HTMLElement &&
                        event.target.closest(
                            'input, textarea, select, [contenteditable], [role="combobox"], [role="listbox"], [role="slider"], [role="spinbutton"]',
                        ))
                )
                    return;

                if (event.key === 'ArrowLeft' && canGoPrevious) {
                    event.preventDefault();
                    void step(-1);
                } else if (event.key === 'ArrowRight' && canGoNext) {
                    event.preventDefault();
                    void step(1);
                }
            }}
            navigation={
                <nav
                    aria-label="Điều hướng câu hỏi"
                    className="border-primary/10 flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-1.5 border-b bg-[#fcfbff] px-3 py-1 sm:gap-x-3 sm:px-5"
                >
                    <AnimateIcon
                        animateOnHover
                        animateOnTap
                        asChild
                        speed={1.5}
                    >
                        <Button
                            ref={listToggleRef}
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="hover:text-primary h-9 gap-2 !rounded-lg bg-transparent px-3 text-sm font-bold text-[#17132f] transition-colors duration-150 hover:bg-transparent dark:hover:bg-transparent [&_svg]:size-[17px] [&_svg]:text-black [&_svg]:transition-colors hover:[&_svg]:text-inherit"
                            aria-pressed={showList}
                            onClick={() => {
                                pageStepRequest.current = null;
                                setPageStepStatus(null);
                                if (!showList) setListPage(questionPage);
                                setShowList(!showList);
                            }}
                        >
                            <>
                                {showList ? (
                                    <ArrowLeft
                                        aria-hidden="true"
                                        className="size-[19px]"
                                    />
                                ) : (
                                    <AnimatedList
                                        aria-hidden="true"
                                        className="size-[19px]"
                                    />
                                )}
                            </>
                            {showList ? 'Về chi tiết' : 'Danh sách câu hỏi'}
                        </Button>
                    </AnimateIcon>
                    {!showList && (
                        <div className="inline-flex shrink-0 items-center gap-1.5 sm:gap-3">
                            <AnimateIcon
                                animateOnHover={canGoPrevious && !stepping}
                                animateOnTap={canGoPrevious && !stepping}
                                asChild
                            >
                                <button
                                    type="button"
                                    className={cn(
                                        QUESTION_STEP_BUTTON,
                                        'border-primary/35 bg-primary/8 text-primary enabled:hover:border-primary/60 enabled:hover:bg-primary/15 disabled:border-primary/10 border disabled:bg-transparent',
                                    )}
                                    aria-label="Câu trước"
                                    disabled={!canGoPrevious}
                                    aria-disabled={stepping || undefined}
                                    onClick={() => void step(-1)}
                                >
                                    <AnimatedChevronLeft
                                        aria-hidden="true"
                                        className="size-[18px]"
                                        strokeWidth={2.7}
                                    />
                                </button>
                            </AnimateIcon>
                            <span
                                aria-live="polite"
                                className="w-16 text-center text-sm font-bold whitespace-nowrap text-[#17132f] tabular-nums"
                            >
                                {index < 0
                                    ? '—'
                                    : (page - 1) * params.limit +
                                      index +
                                      1}{' '}
                                <span className="text-muted-foreground font-medium">
                                    / {query.data?.pagination.total ?? '—'}
                                </span>
                            </span>
                            <AnimateIcon
                                animateOnHover={canGoNext && !stepping}
                                animateOnTap={canGoNext && !stepping}
                                asChild
                            >
                                <button
                                    type="button"
                                    className={cn(
                                        QUESTION_STEP_BUTTON,
                                        'enabled:shadow-primary/25 disabled:bg-primary/5 enabled:bg-[linear-gradient(105deg,#8955f7_0%,#7039ee_48%,#4e1ae5_100%)] enabled:text-white enabled:shadow-sm enabled:hover:brightness-110 enabled:active:brightness-95',
                                    )}
                                    aria-label="Câu tiếp"
                                    disabled={!canGoNext}
                                    aria-disabled={stepping || undefined}
                                    onClick={() => void step(1)}
                                >
                                    <AnimatedChevronRight
                                        aria-hidden="true"
                                        className="size-[18px]"
                                        strokeWidth={2.7}
                                    />
                                </button>
                            </AnimateIcon>
                        </div>
                    )}
                    {!showList && pageStepStatus === 'loading' && (
                        <span
                            role="status"
                            className="text-muted-foreground w-full text-xs"
                        >
                            Đang tải câu hỏi ở trang khác…
                        </span>
                    )}
                    {!showList && pageStepStatus === 'error' && (
                        <span
                            role="alert"
                            className="text-destructive w-full text-xs"
                        >
                            Không tải được trang câu hỏi. Hãy bấm lại để thử.
                        </span>
                    )}
                </nav>
            }
            picker={
                showList ? (
                    <section
                        aria-label="Chọn câu hỏi"
                        className="flex min-h-full flex-col px-4 pt-4 pb-4 sm:px-6"
                    >
                        <div className="border-primary/10 bg-primary/5 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2">
                            <h3 className="text-sm font-bold">
                                Kết quả đang lọc{' '}
                                {query.data && (
                                    <span className="bg-primary/10 text-primary ml-2 rounded-full px-2 py-1 text-xs">
                                        {query.data.pagination.total} câu hỏi
                                    </span>
                                )}
                            </h3>
                            {totalPages > 0 && (
                                <div className="flex items-center gap-1">
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        aria-label="Trang danh sách trước"
                                        disabled={page <= 1}
                                        onClick={() => setListPage(page - 1)}
                                    >
                                        <ChevronLeft />
                                    </Button>
                                    <span
                                        className="text-xs whitespace-nowrap tabular-nums"
                                        aria-live="polite"
                                    >
                                        {result && items.length
                                            ? `${(page - 1) * params.limit + 1}–${(page - 1) * params.limit + items.length} / ${result.pagination.total}`
                                            : `Trang ${page} / ${totalPages}`}
                                    </span>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        aria-label="Trang danh sách tiếp"
                                        disabled={page >= totalPages}
                                        onClick={() => setListPage(page + 1)}
                                    >
                                        <ChevronRight />
                                    </Button>
                                </div>
                            )}
                        </div>
                        {query.isError ? (
                            <div role="alert" className="space-y-2">
                                <p>Không thể tải danh sách câu hỏi.</p>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => void query.refetch()}
                                >
                                    Thử lại
                                </Button>
                            </div>
                        ) : !result && (query.isFetching || query.isLoading) ? (
                            <p
                                role="status"
                                className="py-6 text-sm text-slate-500"
                            >
                                Đang tải câu hỏi…
                            </p>
                        ) : items.length ? (
                            <ul className="space-y-1.5">
                                {items.map((item, offset) => (
                                    <li key={item.id}>
                                        <button
                                            type="button"
                                            aria-current={
                                                item.id === questionId
                                                    ? 'true'
                                                    : undefined
                                            }
                                            className={cn(
                                                'focus-visible:outline-primary border-primary/10 hover:bg-primary/5 flex min-h-[72px] w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors',
                                                item.id === questionId &&
                                                    'border-primary/35 bg-primary/10 shadow-[inset_3px_0_var(--color-primary)]',
                                            )}
                                            onClick={() => {
                                                setQuestionPage(page);
                                                onSelect(item.id);
                                                setShowList(false);
                                                listToggleRef.current?.focus();
                                            }}
                                        >
                                            <span
                                                aria-hidden="true"
                                                className="text-primary bg-primary/10 grid size-[34px] shrink-0 place-items-center rounded-full text-[13px] font-extrabold tabular-nums"
                                            >
                                                {String(
                                                    (page - 1) * params.limit +
                                                        offset +
                                                        1,
                                                ).padStart(2, '0')}
                                            </span>
                                            <span className="min-w-0 flex-1 wrap-anywhere">
                                                <span className="block leading-[21px] font-semibold">
                                                    {item.content}
                                                </span>
                                                <span className="text-muted-foreground mt-1 flex items-center gap-1.5 text-xs">
                                                    <Folder
                                                        aria-hidden
                                                        className="size-3 shrink-0"
                                                    />
                                                    {item.topic}
                                                </span>
                                            </span>
                                            <span
                                                className={cn(
                                                    'shrink-0 rounded-full px-2 py-1 text-xs font-bold',
                                                    item.difficulty === 'HARD'
                                                        ? 'bg-rose-50 text-rose-700'
                                                        : item.difficulty ===
                                                            'MEDIUM'
                                                          ? 'bg-amber-50 text-amber-800'
                                                          : 'bg-emerald-50 text-emerald-800',
                                                )}
                                            >
                                                {
                                                    DIFFICULTY_LABELS[
                                                        item.difficulty
                                                    ]
                                                }
                                            </span>
                                            <ChevronRight
                                                aria-hidden
                                                className="text-primary hidden size-4 shrink-0 sm:block"
                                            />
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="py-6 text-sm text-slate-500">
                                Không có câu hỏi trong kết quả này.
                            </p>
                        )}
                    </section>
                ) : undefined
            }
        />
    );
}
