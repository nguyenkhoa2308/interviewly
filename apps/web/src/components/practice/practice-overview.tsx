'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useId, useState } from 'react';
import { AnimateIcon } from '@animate-ui/react/icons';
import {
    keepPreviousData,
    useQuery,
    useQueryClient,
} from '@tanstack/react-query';
import {
    ArrowRight,
    BookOpen,
    ChevronDown,
    ChevronRight,
    Clock3,
    CodeXml,
    Database,
    Layers,
    MessagesSquare,
    Network,
    Play,
    Shuffle,
    Star,
    type LucideIcon,
} from 'lucide-react';
import { ArrowRight as AnimatedArrowRight } from '@/components/animate-ui/icons/arrow-right';
import { ChevronRight as AnimatedChevronRight } from '@/components/animate-ui/icons/chevron-right';
import { ErrorState } from '@/components/common/error-state';
import { AppPageHeader } from '@/components/layout/app-page-header';
import { DIFFICULTY_LABELS } from '@/components/question-bank/question-labels';
import { Button } from '@/components/ui/button';
import {
    listPracticeAttempts,
    type PracticeSummary,
} from '@/services/practice.service';
import { practiceStatusLabels } from './practice-workspace';
import { PracticeStatsCard } from './practice-stats-card';
import { practiceSurface } from './practice-page-ui';

const shortcut =
    'group grid min-h-[96px] min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 rounded-[18px] bg-[#fdfbff] bg-[radial-gradient(ellipse_at_4%_8%,var(--shortcut-tint),transparent_94%)] px-4 py-3.5 text-left text-[color:var(--shortcut-ink)] shadow-[0_2px_4px_#32205e12,0_6px_15px_-11px_var(--shortcut-ink)] transition-[background-color,box-shadow] duration-400 ease-in-out hover:bg-[color-mix(in_srgb,var(--shortcut-tint)_55%,white)] hover:shadow-[0_3px_6px_#32205e18,0_8px_18px_-11px_var(--shortcut-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--shortcut-ink)] motion-reduce:transition-none';
const historyUrl = '/practice?view=history';
const historyAction =
    'text-primary focus-visible:outline-primary group inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-sm text-sm font-extrabold hover:underline focus-visible:outline-2 focus-visible:outline-offset-2';
const roundUrl = '/practice?view=round';
const difficultyTone = {
    EASY: 'bg-[#dcf5e9] text-[#177747]',
    MEDIUM: 'bg-[#fff1d7] text-[#905209]',
    HARD: 'bg-[#fce6ee] text-[#a52853]',
};
const recentDate = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
});
const recentScore = new Intl.NumberFormat('vi-VN', {
    maximumFractionDigits: 2,
});

export function PracticeOverview() {
    const historyRegionId = useId();
    const [historyExpanded, setHistoryExpanded] = useState(false);
    const [historyPage, setHistoryPage] = useState(1);
    const cache = useQueryClient();
    const history = useQuery({
        queryKey: ['practice', 'history', historyPage],
        queryFn: async ({ queryKey }) => {
            const before =
                cache.getQueryData<
                    Awaited<ReturnType<typeof listPracticeAttempts>>
                >(queryKey);
            const result = await listPracticeAttempts(historyPage);
            if (
                before?.items.some(
                    (attempt) =>
                        attempt.status === 'EVALUATING' &&
                        result.items.some(
                            (updated) =>
                                updated.id === attempt.id &&
                                updated.status !== 'EVALUATING',
                        ),
                )
            ) {
                void cache.invalidateQueries({
                    queryKey: ['practice', 'stats'],
                });
            }
            return result;
        },
        placeholderData: keepPreviousData,
        refetchInterval: ({ state }) =>
            state.data?.items.some((attempt) => attempt.status === 'EVALUATING')
                ? 5000
                : false,
    });
    const attempts = history.data?.items ?? [];
    const visibleAttempts = historyExpanded ? attempts : attempts.slice(0, 3);
    const pagination = history.data?.pagination;
    const hasMoreAttempts = (pagination?.total ?? 0) > 3;
    const lastHistoryPage = Math.max(1, pagination?.totalPages ?? 1);

    if (
        history.isSuccess &&
        !history.isPlaceholderData &&
        historyPage > lastHistoryPage
    ) {
        setHistoryPage(lastHistoryPage);
    }

    return (
        <main className="@container mx-auto w-full max-w-[1600px] space-y-5 px-4 py-5 sm:px-7">
            <AppPageHeader
                eyebrow="Quản lý luyện tập"
                title="Luyện tập của bạn"
                description="Rèn luyện kỹ năng trả lời và nâng cao sự tự tin khi phỏng vấn."
                className="[&_h1]:mt-1 [&_h1]:font-extrabold [&_p:last-child]:leading-6"
            />
            <section className="relative isolate rounded-[22px] bg-[linear-gradient(105deg,#ebe0fa_0%,#e7dafb_47%,#e2d2f8_100%)] @min-[520px]:min-h-[210px]">
                <div className="pointer-events-none absolute inset-0 hidden [clip-path:inset(-128px_0_0_round_0_0_22px_22px)] @min-[520px]:block">
                    <Image
                        src="/images/practice/practice-banner.png"
                        alt=""
                        width={2172}
                        height={724}
                        sizes="(min-width: 1280px) 79vw, 65vw"
                        className="absolute right-0 bottom-0 h-auto w-[58%] max-w-[960px] select-none @min-[880px]:w-[64%]"
                    />
                </div>
                <div className="relative flex min-h-[inherit] flex-col items-start justify-center px-5 py-5 @min-[520px]:max-w-[53%] @min-[880px]:max-w-[47%] @min-[880px]:px-[clamp(30px,3.3cqw,48px)]">
                    <h2 className="text-foreground text-[25px] leading-[1.12] font-[950] tracking-tight @min-[880px]:text-[31px]">
                        Sẵn sàng luyện tập?
                    </h2>
                    <p className="text-foreground/85 mt-2 max-w-[30rem] text-sm leading-6 font-semibold @min-[880px]:text-base">
                        Thực hành trả lời câu hỏi phỏng vấn, nhận phản hồi chi
                        tiết từ AI và cải thiện từng ngày.
                    </p>
                    <Button
                        asChild
                        className="mt-4 h-11 max-w-full gap-2.5 rounded-lg px-4 text-sm font-bold sm:h-12 sm:px-5"
                    >
                        <Link href={roundUrl}>
                            <Play
                                aria-hidden="true"
                                className="size-4 fill-current"
                            />
                            Bắt đầu luyện tập
                            <ArrowRight
                                aria-hidden="true"
                                className="size-[18px]"
                            />
                        </Link>
                    </Button>
                </div>
                <Image
                    src="/images/practice/practice-banner.png"
                    alt=""
                    width={2172}
                    height={724}
                    sizes="100vw"
                    className="pointer-events-none -mt-5 h-auto w-full rounded-b-[22px] @min-[520px]:hidden"
                />
            </section>

            <nav
                aria-label="Lối tắt luyện tập"
                className="grid gap-3 @min-[460px]:grid-cols-2 @min-[980px]:grid-cols-4 @min-[1100px]:gap-4"
            >
                <Link
                    href="/practice?view=random"
                    className={`${shortcut} [--shortcut-ink:#7829df] [--shortcut-tint:#ebdcfc]`}
                >
                    <ShortcutContent
                        icon={Shuffle}
                        title="Luyện tập ngẫu nhiên"
                        description="Thử sức với một bộ câu hỏi bất kỳ."
                    />
                </Link>
                <Link
                    className={`${shortcut} [--shortcut-ink:#5144b2] [--shortcut-tint:#e4e4fa]`}
                    href="/practice?view=topics"
                >
                    <ShortcutContent
                        icon={Layers}
                        title="Theo chủ đề"
                        description="Luyện tập theo lĩnh vực, kiến thức cụ thể."
                    />
                </Link>
                <Link
                    className={`${shortcut} [--shortcut-ink:#93600b] [--shortcut-tint:#ffedc2]`}
                    href="/saved"
                >
                    <ShortcutContent
                        icon={BookOpen}
                        title="Câu hỏi đã lưu"
                        description="Luyện lại các câu hỏi yêu thích."
                    />
                </Link>
                <Link
                    className={`${shortcut} [--shortcut-ink:#2d679e] [--shortcut-tint:#dcecf9]`}
                    href={historyUrl}
                >
                    <ShortcutContent
                        icon={Clock3}
                        title="Lịch sử luyện tập"
                        description="Xem lại toàn bộ quá trình luyện tập."
                    />
                </Link>
            </nav>
            <div
                className={`grid gap-5 @min-[880px]:grid-cols-2 ${historyExpanded ? 'items-start' : 'items-stretch'}`}
            >
                <PracticeStatsCard className={practiceSurface} />

                <section
                    className={`${practiceSurface} @container/recent relative isolate p-4 sm:p-5`}
                >
                    <header className="border-primary/8 flex min-h-[34px] flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b pb-2.5">
                        <h2 className="text-foreground flex items-center gap-2.5 text-lg leading-6 font-bold tracking-tight">
                            <Clock3
                                aria-hidden="true"
                                className="text-primary size-6 shrink-0"
                                strokeWidth={2.25}
                            />
                            Luyện tập gần đây
                        </h2>
                        {historyExpanded || hasMoreAttempts ? (
                            <button
                                type="button"
                                aria-expanded={historyExpanded}
                                aria-controls={historyRegionId}
                                onClick={() => {
                                    if (historyExpanded) setHistoryPage(1);
                                    setHistoryExpanded(!historyExpanded);
                                }}
                                className={historyAction}
                            >
                                {historyExpanded ? 'Thu gọn' : 'Xem tất cả'}
                                <ChevronDown
                                    aria-hidden="true"
                                    className="size-4 transition-transform duration-200 group-aria-expanded:rotate-180 motion-reduce:transition-none"
                                    strokeWidth={2.4}
                                />
                            </button>
                        ) : !history.isPending ? (
                            <Link href={historyUrl} className={historyAction}>
                                Xem tất cả
                                <ArrowRight
                                    aria-hidden="true"
                                    className="size-4"
                                    strokeWidth={2.4}
                                />
                            </Link>
                        ) : null}
                    </header>
                    <div
                        id={historyRegionId}
                        aria-busy={
                            history.isPending || history.isPlaceholderData
                        }
                    >
                        {history.isPending ? (
                            <>
                                <span role="status" className="sr-only">
                                    Đang tải lịch sử luyện tập
                                </span>
                                <div
                                    aria-hidden="true"
                                    className="mt-1 space-y-0.5"
                                >
                                    {[0, 1, 2].map((index) => (
                                        <div
                                            key={index}
                                            className="flex h-[74px] animate-pulse items-center gap-3 motion-reduce:animate-none"
                                        >
                                            <span className="bg-primary/8 size-10 shrink-0 rounded-full @min-[480px]/recent:size-14" />
                                            <div className="min-w-0 flex-1 space-y-2">
                                                <span className="bg-primary/8 block h-3.5 w-3/4 rounded" />
                                                <span className="bg-primary/6 block h-3 w-1/3 rounded" />
                                            </div>
                                            <span className="bg-primary/8 h-7 w-14 shrink-0 rounded-full" />
                                        </div>
                                    ))}
                                </div>
                            </>
                        ) : history.isError ? (
                            <ErrorState
                                title="Không thể tải lịch sử luyện tập"
                                onRetry={() => void history.refetch()}
                            />
                        ) : visibleAttempts.length ? (
                            <ul className="divide-border/65 mt-1 divide-y">
                                {visibleAttempts.map((attempt) => (
                                    <RecentAttempt
                                        key={attempt.id}
                                        attempt={attempt}
                                    />
                                ))}
                            </ul>
                        ) : (
                            <>
                                <div
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-b-[20px]"
                                >
                                    <Image
                                        src="/images/practice/practice-history-cloud-left.png"
                                        alt=""
                                        width={2172}
                                        height={724}
                                        sizes="(min-width: 1280px) 400px, 55vw"
                                        className="absolute bottom-0 left-0 h-auto w-[56%] opacity-60 select-none"
                                    />
                                    <Image
                                        src="/images/practice/practice-history-cloud-right.png"
                                        alt=""
                                        width={2172}
                                        height={724}
                                        sizes="(min-width: 1280px) 400px, 55vw"
                                        className="absolute right-0 bottom-0 h-auto w-[56%] opacity-60 select-none"
                                    />
                                </div>
                                <div className="flex flex-col items-center px-1 pt-2.5 pb-2 text-center @min-[440px]/recent:pt-3 @min-[440px]/recent:pb-3">
                                    <Image
                                        src="/images/practice/practice-history-empty-illustration.png"
                                        alt=""
                                        width={1700}
                                        height={925}
                                        sizes="(min-width: 1280px) 312px, 45vw"
                                        className="pointer-events-none h-auto w-[clamp(8.75rem,45cqw,19.5rem)] max-w-full select-none"
                                    />
                                    <h3 className="mt-2 text-[clamp(1.125rem,3.6cqw,1.5rem)] leading-tight font-[950] tracking-tight text-[#14112b]">
                                        Chưa có lượt luyện tập nào
                                    </h3>
                                    <p className="mt-1.5 max-w-[38ch] text-sm leading-5 font-semibold text-[#514a6e]">
                                        Bắt đầu với một câu hỏi để nhận đánh giá
                                        từ AI và theo dõi quá trình luyện tập
                                        của bạn.
                                    </p>
                                    <div className="mt-3.5 flex w-full max-w-[224px] flex-col gap-2">
                                        <Button
                                            asChild
                                            className="h-10 gap-2 rounded-full! bg-linear-to-br from-[#aa44f1] to-[#6f2bf2] font-extrabold text-white shadow-[0_3px_10px_#7545f530] hover:brightness-95"
                                        >
                                            <Link href={roundUrl}>
                                                <Play
                                                    aria-hidden="true"
                                                    className="size-4 fill-current"
                                                />
                                                Bắt đầu luyện tập
                                            </Link>
                                        </Button>
                                        <AnimateIcon
                                            asChild
                                            animateOnHover
                                            speed={0.85}
                                        >
                                            <Button
                                                asChild
                                                variant="outline"
                                                className="border-primary/25! hover:bg-primary/5 h-9 gap-2 rounded-full! bg-white/40 font-extrabold focus-visible:ring-2"
                                            >
                                                <Link href="/practice?view=topics">
                                                    <BookOpen
                                                        aria-hidden="true"
                                                        className="size-[17px]"
                                                    />
                                                    Chọn câu hỏi khác
                                                    <AnimatedArrowRight
                                                        aria-hidden="true"
                                                        className="size-4"
                                                        strokeWidth={2.5}
                                                    />
                                                </Link>
                                            </Button>
                                        </AnimateIcon>
                                    </div>
                                </div>
                            </>
                        )}
                        {historyExpanded &&
                            pagination &&
                            (historyPage > 1 || pagination.totalPages > 1) && (
                                <nav
                                    aria-label="Phân trang luyện tập gần đây"
                                    className="border-primary/8 mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5"
                                >
                                    <span
                                        role="status"
                                        className="text-xs font-bold text-[#514a6e] tabular-nums"
                                    >
                                        {history.isPlaceholderData
                                            ? 'Đang tải…'
                                            : `Trang ${pagination.page} / ${pagination.totalPages}`}
                                    </span>
                                    <div className="flex items-center gap-1">
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            disabled={
                                                historyPage === 1 ||
                                                history.isPlaceholderData
                                            }
                                            onClick={() =>
                                                setHistoryPage(
                                                    (page) => page - 1,
                                                )
                                            }
                                        >
                                            Trang trước
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            disabled={
                                                historyPage >=
                                                    pagination.totalPages ||
                                                history.isPlaceholderData
                                            }
                                            onClick={() =>
                                                setHistoryPage(
                                                    (page) => page + 1,
                                                )
                                            }
                                        >
                                            Trang sau
                                        </Button>
                                    </div>
                                </nav>
                            )}
                    </div>
                </section>
            </div>
        </main>
    );
}

function ShortcutContent({
    icon: Icon,
    title,
    description,
}: {
    icon: LucideIcon;
    title: string;
    description: string;
}) {
    return (
        <>
            <Icon
                aria-hidden="true"
                strokeWidth={2.4}
                className="size-[30px]"
            />
            <span className="min-w-0">
                <span className="block text-[16px] leading-[1.2] font-[950] tracking-[-0.035em] text-[#15112b] @min-[1120px]:text-[18px]">
                    {title}
                </span>
                <span className="mt-1 block text-[14px] leading-[1.35] font-medium text-[#4b4563]">
                    {description}
                </span>
            </span>
            <span
                aria-hidden="true"
                className="grid size-[30px] place-items-center rounded-full bg-white/90 shadow-[0_2px_5px_#32205e12] transition-colors duration-400 ease-in-out group-hover:bg-[var(--shortcut-ink)] group-hover:text-white motion-reduce:transition-none @min-[1120px]:size-8"
            >
                <ChevronRight strokeWidth={2.5} className="size-[17px]" />
            </span>
        </>
    );
}

function RecentAttempt({ attempt }: { attempt: PracticeSummary }) {
    const question = attempt.question;
    const score = attempt.status === 'COMPLETED' ? attempt.score : null;
    const isDatabaseTopic =
        /\b(sql|postgresql|mysql|redis|mongodb|database|nosql)\b|cơ sở dữ liệu/i.test(
            question?.topic ?? '',
        );
    const Icon = isDatabaseTopic
        ? Database
        : (recentCategoryIcons[question?.category ?? 'GENERAL'] ?? CodeXml);

    return (
        <li>
            <AnimateIcon asChild animateOnHover speed={0.85}>
                <Link
                    href={`/practice?attempt=${attempt.id}`}
                    className="group hover:bg-primary/4 focus-visible:outline-primary grid min-h-[74px] grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-2.5 rounded-xl py-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none @min-[480px]/recent:gap-3"
                >
                    <span
                        aria-hidden="true"
                        className="text-primary grid size-10 place-items-center rounded-full bg-[#efe8fb] @min-[480px]/recent:size-14"
                    >
                        <Icon
                            className="size-[22px] @min-[480px]/recent:size-7"
                            strokeWidth={2.5}
                        />
                    </span>
                    <span className="min-w-0">
                        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="line-clamp-2 max-w-full min-w-0 text-sm leading-5 font-extrabold [overflow-wrap:anywhere] text-[#14112b]">
                                {question?.content ?? 'Lượt luyện tập'}
                            </span>
                            {question && (
                                <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                                    <span className="max-w-full rounded-full bg-[#eee4fc] px-2 py-0.5 text-xs leading-4 font-extrabold [overflow-wrap:anywhere] text-[#5a25ba]">
                                        {question.topic}
                                    </span>
                                    <span
                                        className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs leading-4 font-extrabold whitespace-nowrap ${difficultyTone[question.difficulty]}`}
                                    >
                                        <Star
                                            aria-hidden="true"
                                            className="size-3"
                                            strokeWidth={2.5}
                                        />
                                        {DIFFICULTY_LABELS[question.difficulty]}
                                    </span>
                                </span>
                            )}
                        </span>
                        <span className="mt-1 flex items-center gap-1.5 text-[13px] leading-4 font-semibold text-[#514a6e]">
                            <Clock3
                                aria-hidden="true"
                                className="size-3.5 shrink-0"
                                strokeWidth={2.1}
                            />
                            <time dateTime={attempt.createdAt}>
                                {recentDate.format(new Date(attempt.createdAt))}
                            </time>
                        </span>
                    </span>
                    {score !== null ? (
                        <span className="rounded-full bg-[#dcf5e5] px-2 py-1.5 text-center text-[13px] leading-4 font-[950] whitespace-nowrap text-[#12693a] tabular-nums @min-[480px]/recent:min-w-[68px] @min-[480px]/recent:text-base">
                            {recentScore.format(score)}/10
                        </span>
                    ) : (
                        <span className="text-muted-foreground max-w-20 text-right text-xs font-medium">
                            {attempt.status === 'COMPLETED'
                                ? 'Chưa có điểm'
                                : practiceStatusLabels[attempt.status]}
                        </span>
                    )}
                    <AnimatedChevronRight
                        aria-hidden="true"
                        className="text-foreground group-hover:text-primary size-[18px] shrink-0"
                        strokeWidth={2.4}
                    />
                </Link>
            </AnimateIcon>
        </li>
    );
}

const recentCategoryIcons: Partial<
    Record<NonNullable<PracticeSummary['question']>['category'], LucideIcon>
> = {
    BEHAVIORAL: MessagesSquare,
    SYSTEM_DESIGN: Network,
};
