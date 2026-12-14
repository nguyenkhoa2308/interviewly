'use client';

import Image from 'next/image';
import Link from 'next/link';

import { useEffect, useId, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Portal } from 'radix-ui';
import { cn } from '@/lib/utils';
import {
    Bookmark,
    BookmarkCheck,
    BookOpen,
    ChevronDown,
    Flame,
    Sparkles,
    BriefcaseBusiness,
    ChartNoAxesColumnIncreasing,
    Code2,
    Play,
    CircleAlert,
    Info,
    LoaderCircle,
    Tag,
} from 'lucide-react';
import { X as AnimatedX } from 'pulsoicon-react/icons/x';

import { Button } from '@/components/ui/button';
import { useQuestion } from '@/hooks/question-bank';
import type { PublicQuestion } from '@/types/question-bank';
import {
    CATEGORY_LABELS,
    DIFFICULTY_LABELS,
    EXPERIENCE_LABELS,
} from './question-labels';

const drawerImages = '/images/question-bank/question-detail';

interface QuestionDetailPanelProps {
    questionId: string | null;
    open: boolean;
    inline?: boolean;
    restoreFocus?: boolean;
    navigation?: React.ReactNode;
    picker?: React.ReactNode;
    bookmarkPending: boolean;
    onOpenChange: (open: boolean) => void;
    onKeyDown?: (event: KeyboardEvent) => void;
    onToggleBookmark: (question: PublicQuestion) => void;
}

export function QuestionDetailPanel({
    questionId,
    open,
    inline = false,
    restoreFocus = true,
    navigation,
    picker,
    bookmarkPending,
    onOpenChange,
    onKeyDown,
    onToggleBookmark,
}: QuestionDetailPanelProps) {
    const questionQuery = useQuestion(questionId ?? '', open);
    const question =
        questionQuery.data?.id === questionId ? questionQuery.data : undefined;
    const referenceAnswer = question?.referenceAnswer?.trim();
    const panelRef = useRef<HTMLElement>(null);
    const bodyRef = useRef<HTMLDivElement>(null);
    const closeButtonRef = useRef<HTMLButtonElement>(null);
    const titleId = useId();
    const reduceMotion = useReducedMotion();
    const isPicking = Boolean(picker);

    useEffect(() => {
        if (bodyRef.current) bodyRef.current.scrollTop = 0;
    }, [questionId, isPicking]);

    useEffect(() => {
        if (!open) return;

        const previouslyFocused = document.activeElement as HTMLElement | null;
        const originalOverflow = document.body.style.overflow;
        if (!inline) document.body.style.overflow = 'hidden';
        const focusFrame = requestAnimationFrame(() => {
            if (!panelRef.current?.contains(document.activeElement)) {
                closeButtonRef.current?.focus();
            }
        });

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                if (
                    event.defaultPrevented ||
                    (inline &&
                        !panelRef.current?.contains(document.activeElement))
                )
                    return;
                event.preventDefault();
                onOpenChange(false);
                return;
            }

            if (event.key !== 'Tab' || inline || !panelRef.current) {
                return;
            }

            const focusable = Array.from(
                panelRef.current.querySelectorAll<HTMLElement>(
                    'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
                ),
            ).filter((element) => element.getClientRects().length > 0);
            if (focusable.length === 0) return;

            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        };

        document.addEventListener('keydown', handleKeyDown);

        return () => {
            cancelAnimationFrame(focusFrame);
            document.removeEventListener('keydown', handleKeyDown);
            if (!inline) document.body.style.overflow = originalOverflow;
            if (restoreFocus && previouslyFocused?.isConnected) {
                previouslyFocused.focus();
            }
        };
    }, [inline, onOpenChange, open, restoreFocus]);

    useEffect(() => {
        if (!open || !onKeyDown) return;

        function handleDrawerShortcut(event: KeyboardEvent) {
            if (
                event.target === document.body ||
                (event.target instanceof Node &&
                    panelRef.current?.contains(event.target))
            ) {
                onKeyDown?.(event);
            }
        }

        document.addEventListener('keydown', handleDrawerShortcut);
        return () =>
            document.removeEventListener('keydown', handleDrawerShortcut);
    }, [open, onKeyDown]);

    if (!open) return null;

    const content = (
        <>
            {!inline && (
                <div
                    aria-hidden="true"
                    className="bg-foreground/40 fixed inset-0 z-40 backdrop-blur-[5px]"
                    onClick={() => onOpenChange(false)}
                />
            )}
            <motion.aside
                ref={panelRef}
                role={inline ? 'region' : 'dialog'}
                aria-modal={inline ? undefined : true}
                aria-labelledby={titleId}
                initial={
                    reduceMotion
                        ? false
                        : { x: inline ? 8 : '100%', opacity: 0 }
                }
                animate={{ x: 0, opacity: 1 }}
                exit={
                    reduceMotion
                        ? undefined
                        : { x: inline ? 8 : '100%', opacity: 0 }
                }
                transition={{
                    x: {
                        duration: 0.2,
                        ease: [0.22, 1, 0.36, 1],
                    },
                    opacity: { duration: 0.24, ease: 'easeOut' },
                }}
                className={cn(
                    'flex w-full min-w-0 flex-col overflow-hidden bg-[#faf8fd] text-[#17132f]',
                    inline
                        ? 'sticky top-20 h-[calc(100dvh-6.25rem)] rounded-xl border border-slate-200/80'
                        : 'fixed inset-y-0 right-0 z-50 h-dvh max-h-dvh shadow-[0_20px_60px_rgba(43,25,85,.12),0_4px_16px_rgba(43,25,85,.06)] sm:max-w-[560px] sm:rounded-l-[20px]',
                )}
            >
                <header className="relative isolate flex min-h-16 shrink-0 items-center gap-3.5 overflow-hidden border-b border-[#dccff8] bg-[linear-gradient(105deg,#fcfaff_0%,#f5f0fd_55%,#ede4fc_100%)] px-4 pt-[env(safe-area-inset-top)] pr-16 sm:min-h-20 sm:px-7">
                    <span
                        aria-hidden
                        className="pointer-events-none absolute -right-5 bottom-0 z-0 w-[60%] max-w-[375px] select-none"
                    >
                        <Image
                            width={2172}
                            height={724}
                            sizes="(min-width: 640px) 328px, 52vw"
                            src={drawerImages + '/header-cloud-decoration.png'}
                            alt=""
                            className="h-auto w-full"
                        />
                    </span>
                    <span
                        aria-hidden
                        className="relative z-[2] size-11 shrink-0"
                    >
                        <Image
                            fill
                            sizes="68px"
                            src={drawerImages + '/question-detail-icon.png'}
                            alt=""
                            className="scale-[1.55] object-contain"
                        />
                    </span>
                    <h2
                        id={titleId}
                        className="relative z-[2] text-[21px] leading-8 font-extrabold tracking-tight text-[#17132f] sm:text-2xl"
                    >
                        Chi tiết câu hỏi
                    </h2>
                    <button
                        ref={closeButtonRef}
                        type="button"
                        className="absolute top-1/2 right-4 z-[2] grid size-9 -translate-y-1/2 cursor-pointer place-items-center rounded-lg text-[#625a7d] transition-colors duration-150 hover:bg-[#7545f5]/8 focus-visible:ring-2 focus-visible:ring-[#bda5ff] focus-visible:outline-none sm:right-7"
                        aria-label="Đóng chi tiết câu hỏi"
                        onClick={() => onOpenChange(false)}
                    >
                        <AnimatedX aria-hidden="true" className="size-[22px]" />
                    </button>
                </header>
                {navigation}

                <div className="relative isolate flex min-h-0 flex-1 flex-col bg-[linear-gradient(155deg,#fcfaff_0%,#faf8fd_55%,#f5f0fc_100%)]">
                    {question || isPicking ? (
                        <QuestionDrawerDecoration />
                    ) : null}
                    <div
                        ref={bodyRef}
                        className="relative z-10 min-h-0 flex-1 [scrollbar-width:thin] [scrollbar-color:color-mix(in_oklab,var(--color-primary)_24%,transparent)_transparent] overflow-x-hidden overflow-y-auto overscroll-contain"
                    >
                        {picker ??
                            (questionQuery.isLoading ? (
                                <QuestionDetailSkeleton />
                            ) : questionQuery.isError || !question ? (
                                <div
                                    className="flex min-h-72 flex-col items-center justify-center text-center"
                                    role="alert"
                                >
                                    <CircleAlert className="size-9 text-rose-500" />
                                    <h2 className="mt-4 text-lg font-black text-slate-950">
                                        Không thể tải câu hỏi
                                    </h2>
                                    <p className="mt-2 max-w-sm text-sm leading-6 font-medium text-slate-500">
                                        Dữ liệu có thể đã thay đổi. Vui lòng thử
                                        tải lại.
                                    </p>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        className="mt-5"
                                        onClick={() =>
                                            void questionQuery.refetch()
                                        }
                                    >
                                        Thử lại
                                    </Button>
                                </div>
                            ) : (
                                <article className="flex min-h-full min-w-0 flex-col px-4 pt-5 pb-4 sm:px-7">
                                    <div className="relative isolate flex min-w-0 items-center gap-4">
                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap gap-2.5">
                                                <MetadataBadge tone="primary">
                                                    <Sparkles
                                                        aria-hidden
                                                        className="size-4"
                                                    />
                                                    {
                                                        CATEGORY_LABELS[
                                                            question.category
                                                        ]
                                                    }
                                                </MetadataBadge>
                                                <MetadataBadge
                                                    tone={
                                                        question.difficulty ===
                                                        'HARD'
                                                            ? 'danger'
                                                            : question.difficulty ===
                                                                'MEDIUM'
                                                              ? 'warning'
                                                              : 'success'
                                                    }
                                                >
                                                    {question.difficulty ===
                                                        'HARD' && (
                                                        <Flame
                                                            aria-hidden
                                                            className="size-4"
                                                        />
                                                    )}
                                                    {
                                                        DIFFICULTY_LABELS[
                                                            question.difficulty
                                                        ]
                                                    }
                                                </MetadataBadge>
                                            </div>

                                            <p className="text-primary mt-4 text-xs font-bold tracking-wide uppercase">
                                                Câu hỏi
                                            </p>
                                            <h2 className="text-foreground mt-2 max-w-[28rem] text-[20px] leading-snug font-extrabold tracking-tight [overflow-wrap:anywhere] break-words sm:text-[24px] sm:leading-[1.32]">
                                                {question.content}
                                            </h2>
                                        </div>
                                    </div>

                                    {question.context ? (
                                        <section className="border-primary/20 mt-7 border-l-2 pl-4 sm:pl-5">
                                            <h3 className="text-sm font-extrabold text-slate-950">
                                                Bối cảnh
                                            </h3>
                                            <p className="mt-2 text-sm leading-7 font-medium [overflow-wrap:anywhere] break-words whitespace-pre-wrap text-slate-600">
                                                {question.context}
                                            </p>
                                        </section>
                                    ) : null}

                                    {referenceAnswer ? (
                                        <AnswerDisclosure
                                            key={`${question.id}:${open}`}
                                            referenceAnswer={referenceAnswer}
                                        />
                                    ) : null}

                                    <section className="mt-5">
                                        <h3 className="text-foreground flex items-center gap-2.5 text-[17px] font-bold">
                                            <span
                                                aria-hidden="true"
                                                className="bg-primary h-[22px] w-1.5 shrink-0 rounded-full"
                                            />
                                            Thông tin liên quan
                                        </h3>
                                        <dl className="border-primary/15 bg-primary/5 sm:divide-primary/15 mt-3 grid min-h-[80px] gap-4 rounded-[15px] border px-4 py-3.5 sm:grid-cols-3 sm:divide-x sm:[&>*:not(:first-child)]:pl-3">
                                            <MetadataItem
                                                icon={Tag}
                                                label="Chủ đề"
                                                value={question.topic}
                                            />
                                            <MetadataItem
                                                icon={BriefcaseBusiness}
                                                label="Vai trò"
                                                value={question.targetRole}
                                            />
                                            <MetadataItem
                                                icon={
                                                    ChartNoAxesColumnIncreasing
                                                }
                                                label="Kinh nghiệm"
                                                value={
                                                    question.experienceLevel
                                                        ? EXPERIENCE_LABELS[
                                                              question
                                                                  .experienceLevel
                                                          ]
                                                        : 'Mọi cấp độ'
                                                }
                                            />
                                        </dl>
                                        {!!question.technologies?.length && (
                                            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                                                <Code2
                                                    aria-hidden="true"
                                                    className="text-primary size-4"
                                                />
                                                <span className="font-semibold">
                                                    Công nghệ
                                                </span>
                                                <ul className="flex flex-wrap gap-1.5">
                                                    {question.technologies.map(
                                                        (technology) => (
                                                            <li
                                                                key={technology}
                                                                className="bg-primary/10 text-primary max-w-full rounded-md px-2 py-1 text-xs font-semibold [overflow-wrap:anywhere]"
                                                            >
                                                                {technology}
                                                            </li>
                                                        ),
                                                    )}
                                                </ul>
                                            </div>
                                        )}
                                    </section>
                                </article>
                            ))}
                    </div>
                </div>

                {question && !picker ? (
                    <footer className="border-primary/10 bg-card relative z-10 grid shrink-0 grid-cols-2 gap-2 border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:gap-3 sm:px-7">
                        <Button
                            type="button"
                            variant="outline"
                            className="min-h-11 rounded-lg whitespace-normal sm:min-h-12"
                            aria-pressed={question.isBookmarked}
                            disabled={bookmarkPending}
                            onClick={() => onToggleBookmark(question)}
                        >
                            {bookmarkPending ? (
                                <LoaderCircle className="animate-spin" />
                            ) : question.isBookmarked ? (
                                <BookmarkCheck />
                            ) : (
                                <Bookmark />
                            )}
                            {question.isBookmarked
                                ? 'Bỏ lưu câu hỏi'
                                : 'Lưu câu hỏi'}
                        </Button>
                        <Button
                            asChild
                            className="min-h-11 rounded-lg text-center whitespace-normal sm:min-h-12"
                        >
                            <Link href={`/practice?question=${question.id}`}>
                                <Play aria-hidden="true" className="size-4" />
                                Luyện tập
                            </Link>
                        </Button>
                    </footer>
                ) : null}
            </motion.aside>
        </>
    );

    return inline ? (
        content
    ) : (
        <Portal.Root className="fixed inset-0 z-[60]">{content}</Portal.Root>
    );
}

function QuestionDrawerDecoration() {
    return (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden aspect-[3/1] max-h-[24dvh] sm:block">
            <Image
                src={drawerImages + '/drawer-robot-and-clouds.png'}
                alt=""
                width={2172}
                height={724}
                sizes="560px"
                className="pointer-events-none absolute inset-0 h-full w-full object-contain object-bottom select-none"
            />
        </div>
    );
}

function AnswerDisclosure({ referenceAnswer }: { referenceAnswer: string }) {
    const [expanded, setExpanded] = useState(false);
    const panelId = useId();

    return (
        <section className="border-primary/20 bg-primary/5 mt-5 overflow-hidden rounded-2xl border">
            <button
                type="button"
                className="group bg-primary/5 focus-visible:ring-primary/40 flex min-h-[52px] w-full items-center justify-between gap-4 px-5 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset"
                aria-label={
                    expanded ? 'Ẩn đáp án tham khảo' : 'Xem đáp án tham khảo'
                }
                aria-expanded={expanded}
                aria-controls={panelId}
                onClick={() => setExpanded((current) => !current)}
            >
                <span className="flex min-w-0 items-center gap-2.5">
                    <BookOpen
                        aria-hidden="true"
                        className="text-primary size-6 shrink-0"
                    />
                    <span className="text-primary block text-base font-bold">
                        Đáp án tham khảo
                    </span>
                </span>
                <span
                    className={cn(
                        'text-primary shrink-0 transition-transform duration-300 ease-out motion-reduce:transition-none',
                        expanded && 'rotate-180',
                    )}
                    aria-hidden="true"
                >
                    <ChevronDown className="size-4.5" />
                </span>
            </button>

            <div
                id={panelId}
                role="region"
                aria-label="Đáp án tham khảo"
                aria-hidden={!expanded}
                inert={!expanded}
                className={cn(
                    'grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                    expanded
                        ? 'grid-rows-[1fr] opacity-100'
                        : 'grid-rows-[0fr] opacity-0',
                )}
            >
                <div className="min-h-0 overflow-hidden">
                    <div className="border-primary/10 border-t bg-white/65 px-4 py-3.5 sm:px-6">
                        <div className="mb-2 flex items-start gap-2 text-xs leading-5 font-medium text-slate-600">
                            <Info className="text-primary mt-0.5 size-4 shrink-0" />
                            Đây là một cách trả lời tham khảo; có thể có nhiều
                            cách diễn đạt hoặc giải pháp đúng.
                        </div>
                        <p className="text-foreground text-sm leading-relaxed [overflow-wrap:anywhere] break-words whitespace-pre-wrap sm:text-[15px]">
                            {referenceAnswer}
                        </p>
                    </div>
                </div>
            </div>
        </section>
    );
}

function MetadataBadge({
    children,
    tone,
}: {
    children: React.ReactNode;
    tone: 'primary' | 'danger' | 'warning' | 'success';
}) {
    return (
        <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${
                tone === 'danger'
                    ? 'bg-rose-50 text-rose-700'
                    : tone === 'warning'
                      ? 'bg-amber-50 text-amber-700'
                      : tone === 'success'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-primary/10 text-primary'
            }`}
        >
            {children}
        </span>
    );
}

function MetadataItem({
    icon: Icon,
    label,
    value,
}: {
    icon: typeof Tag;
    label: string;
    value: string;
}) {
    return (
        <div className="flex min-w-0 gap-3">
            <Icon className="text-primary mt-0.5 size-[21px] shrink-0" />
            <div className="min-w-0">
                <dt className="text-muted-foreground text-xs font-medium">
                    {label}
                </dt>
                <dd className="mt-1 text-sm leading-5 font-bold [overflow-wrap:anywhere] break-words text-slate-800">
                    {value}
                </dd>
            </div>
        </div>
    );
}

function QuestionDetailSkeleton() {
    return (
        <div role="status" aria-label="Đang tải chi tiết câu hỏi">
            <div className="flex gap-2">
                <div className="bg-primary/10 h-6 w-24 animate-pulse rounded-md" />
                <div className="bg-primary/10 h-6 w-20 animate-pulse rounded-md" />
            </div>
            <div className="mt-7 h-3 w-16 animate-pulse rounded bg-slate-100" />
            <div className="mt-3 h-6 w-full animate-pulse rounded bg-slate-100" />
            <div className="mt-2 h-6 w-4/5 animate-pulse rounded bg-slate-100" />
            <div className="border-primary/10 mt-9 border-l-2 pl-5">
                <div className="h-4 w-20 animate-pulse rounded bg-slate-100" />
                <div className="mt-3 h-4 w-full animate-pulse rounded bg-slate-100" />
                <div className="mt-2 h-4 w-5/6 animate-pulse rounded bg-slate-100" />
            </div>
            <span className="sr-only">Đang tải câu hỏi…</span>
        </div>
    );
}
