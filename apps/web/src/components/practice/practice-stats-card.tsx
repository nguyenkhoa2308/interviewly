'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
    ArrowDown,
    ArrowUp,
    CircleCheck,
    Play,
    Star,
    type LucideIcon,
} from 'lucide-react';
import { ErrorState } from '@/components/common/error-state';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import {
    getPracticeStats,
    practiceStatsDays,
    type PracticeStats,
    type PracticeStatsDays,
} from '@/services/practice.service';

const scoreFormat = new Intl.NumberFormat('vi-VN', {
    maximumFractionDigits: 1,
});
const counts = new Intl.NumberFormat('vi-VN');

function percentageDelta(current: number, previous: number) {
    return previous > 0
        ? Math.round(((current - previous) / previous) * 100)
        : null;
}

export function PracticeStatsCard({ className }: { className?: string }) {
    const [days, setDays] = useState<PracticeStatsDays>(7);
    const stats = useQuery({
        queryKey: ['practice', 'stats', days],
        queryFn: () => getPracticeStats(days),
    });
    const current = stats.data?.current;
    const previous = stats.data?.previous;

    return (
        <section
            aria-busy={stats.isPending}
            className={cn(
                '@container/stats flex flex-col p-4 sm:p-5',
                className,
            )}
        >
            <header className="flex min-h-[34px] shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <h2 className="text-foreground flex items-center gap-2.5 text-lg leading-6 font-bold tracking-tight">
                    <span
                        aria-hidden="true"
                        className="[&>span]:bg-primary flex size-6 shrink-0 items-end gap-[3px] pb-0.5 [&>span]:w-1.5 [&>span]:rounded-xs"
                    >
                        <span className="h-3" />
                        <span className="h-4" />
                        <span className="h-5" />
                    </span>
                    Thống kê luyện tập
                </h2>
                <Select
                    value={String(days)}
                    onValueChange={(value) => {
                        const selected = practiceStatsDays.find(
                            (period) => String(period) === value,
                        );
                        if (selected !== undefined) setDays(selected);
                    }}
                >
                    <SelectTrigger
                        aria-label="Khoảng thời gian thống kê"
                        className="bg-card h-9 w-auto max-w-full shrink-0 cursor-pointer rounded-lg px-3 text-sm font-semibold"
                    >
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent align="end">
                        {practiceStatsDays.map((value) => (
                            <SelectItem key={value} value={String(value)}>
                                {value} ngày gần nhất
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </header>

            {stats.isError && !current ? (
                <ErrorState
                    title="Không thể tải thống kê luyện tập"
                    onRetry={() => void stats.refetch()}
                />
            ) : (
                <>
                    {stats.isRefetchError && (
                        <ErrorState
                            title="Không thể cập nhật thống kê luyện tập"
                            description="Các số liệu bên dưới là kết quả tải thành công gần nhất."
                            onRetry={() => void stats.refetch()}
                        />
                    )}
                    <dl className="mt-3.5 grid shrink-0 gap-3 @min-[330px]/stats:grid-cols-3">
                        <Metric
                            icon={Play}
                            iconTone="fill-[#e5cffb] text-[#8b38ef]"
                            label="Lượt luyện tập"
                            value={
                                current ? counts.format(current.attempts) : null
                            }
                            delta={
                                current && previous
                                    ? percentageDelta(
                                          current.attempts,
                                          previous.attempts,
                                      )
                                    : null
                            }
                            unit="%"
                            loading={stats.isPending}
                        />
                        <Metric
                            icon={Star}
                            iconTone="fill-[#ffc83d] text-[#ffc83d]"
                            label="Điểm trung bình"
                            value={
                                current?.averageScore == null
                                    ? null
                                    : scoreFormat.format(current.averageScore)
                            }
                            suffix="/ 10"
                            delta={
                                current?.averageScore == null ||
                                previous?.averageScore == null
                                    ? null
                                    : Math.round(
                                          (current.averageScore -
                                              previous.averageScore) *
                                              10,
                                      ) / 10
                            }
                            loading={stats.isPending}
                        />
                        <Metric
                            icon={CircleCheck}
                            iconTone="text-[#8b38ef]"
                            label="Câu hỏi đã luyện"
                            value={
                                current
                                    ? counts.format(current.questions)
                                    : null
                            }
                            delta={
                                current && previous
                                    ? percentageDelta(
                                          current.questions,
                                          previous.questions,
                                      )
                                    : null
                            }
                            unit="%"
                            loading={stats.isPending}
                        />
                    </dl>
                    <ScoreChart
                        daily={stats.data?.daily ?? []}
                        loading={stats.isPending}
                        hasAttempts={(current?.attempts ?? 0) > 0}
                    />
                </>
            )}
        </section>
    );
}

function Metric({
    icon: Icon,
    iconTone,
    label,
    value,
    suffix,
    delta,
    unit = '',
    loading,
}: {
    icon: LucideIcon;
    iconTone: string;
    label: string;
    value: string | null;
    suffix?: string;
    delta: number | null;
    unit?: string;
    loading: boolean;
}) {
    const TrendIcon = (delta ?? 0) < 0 ? ArrowDown : ArrowUp;
    return (
        <div className="bg-primary/7 grid min-h-[72px] min-w-0 grid-cols-[auto_minmax(0,1fr)] content-center items-start gap-x-2 gap-y-1 rounded-xl px-2.5 py-3 @min-[520px]/stats:px-3.5">
            <Icon
                aria-hidden="true"
                strokeWidth={2.35}
                className={cn(
                    iconTone,
                    'col-start-1 row-start-1 size-[21px] @min-[480px]/stats:size-7',
                )}
            />
            <dt className="col-start-2 row-start-2 text-[13px] leading-4 font-semibold text-[#48415f] @min-[480px]/stats:text-sm">
                {label}
            </dt>
            <dd className="col-start-2 row-start-1 flex min-h-[23px] flex-wrap items-baseline justify-between gap-x-1.5 gap-y-0.5">
                {loading ? (
                    <span
                        aria-hidden="true"
                        className="bg-primary/12 inline-block h-5 w-10 animate-pulse rounded motion-reduce:animate-none"
                    />
                ) : (
                    <span className="text-[21px] leading-none font-[950] whitespace-nowrap text-[#14112b] tabular-nums @min-[480px]/stats:text-[24px]">
                        {value ?? <span aria-label="Chưa có điểm">—</span>}
                        {value !== null && suffix ? (
                            <span className="ml-0.5 text-[0.8em]">
                                {suffix}
                            </span>
                        ) : null}
                    </span>
                )}
                {delta !== null && delta !== 0 && (
                    <span
                        className={cn(
                            'inline-flex items-center gap-0.5 text-xs leading-4 font-extrabold whitespace-nowrap tabular-nums',
                            delta > 0 ? 'text-green-700' : 'text-rose-700',
                        )}
                    >
                        <TrendIcon
                            aria-hidden="true"
                            className="size-3 shrink-0"
                            strokeWidth={2.5}
                        />
                        {delta > 0 ? '+' : '−'}
                        {scoreFormat.format(Math.abs(delta))}
                        {unit}
                    </span>
                )}
            </dd>
        </div>
    );
}

function shortDate(date: string) {
    return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}

const ticks = [10, 8, 6, 4, 2, 0];

function ScoreChart({
    daily,
    loading,
    hasAttempts,
}: {
    daily: PracticeStats['daily'];
    loading: boolean;
    hasAttempts: boolean;
}) {
    const hasScores = daily.some((day) => day.averageScore !== null);
    const labelCount = Math.min(daily.length, 7);
    const labels = Array.from({ length: labelCount }, (_, index) =>
        labelCount === 1
            ? 0
            : Math.round((index * (daily.length - 1)) / (labelCount - 1)),
    );

    return (
        <figure className="mt-5 flex flex-1 flex-col">
            <figcaption className="sr-only">
                Điểm trung bình mỗi ngày, theo thang 0 đến 10
            </figcaption>
            <div
                className={cn(
                    'relative min-h-36 flex-1',
                    !hasScores && !loading && 'bg-primary/5 rounded-xl',
                )}
            >
                <div
                    aria-hidden="true"
                    className={cn(
                        'pointer-events-none absolute inset-0 flex flex-col justify-between',
                        !hasScores && 'invisible',
                    )}
                >
                    {ticks.map((tick) => (
                        <div
                            key={tick}
                            className="relative ml-7 h-px bg-[#ece5fa]"
                        >
                            <span className="absolute top-1/2 -left-7 w-5 -translate-y-1/2 text-right text-xs font-bold text-[#514a6e] tabular-nums">
                                {tick}
                            </span>
                        </div>
                    ))}
                </div>
                {loading ? (
                    <div
                        role="status"
                        className="bg-muted/50 absolute inset-0 grid place-items-center rounded-xl motion-safe:animate-pulse"
                    >
                        <span className="sr-only">Đang tải thống kê…</span>
                    </div>
                ) : hasScores ? (
                    <div className="absolute inset-y-0 right-0 left-7 flex">
                        {daily.map(({ date, averageScore }, index) => (
                            <div
                                key={date}
                                className="group focus-visible:bg-primary/5 relative flex min-w-0 flex-1 items-end justify-center outline-none"
                                tabIndex={averageScore === null ? undefined : 0}
                                role={averageScore === null ? undefined : 'img'}
                                aria-hidden={
                                    averageScore === null ? true : undefined
                                }
                                aria-label={
                                    averageScore === null
                                        ? undefined
                                        : `${shortDate(date)}: ${scoreFormat.format(averageScore)} trên 10`
                                }
                            >
                                {averageScore !== null && (
                                    <>
                                        <div
                                            className="min-h-px w-[58%] max-w-11 min-w-px rounded-t-[5px] bg-linear-to-b from-[#ce98fa] to-[#8139ed] group-hover:brightness-95"
                                            style={{
                                                height: `${averageScore * 10}%`,
                                            }}
                                        />
                                        <div
                                            aria-hidden="true"
                                            className={cn(
                                                'pointer-events-none absolute -top-1 z-10 hidden -translate-y-full rounded-md bg-[#262039] px-2 py-1 text-xs font-semibold whitespace-nowrap text-white shadow-sm group-hover:block group-focus-visible:block',
                                                index < daily.length / 6
                                                    ? 'left-0'
                                                    : index >
                                                        (daily.length * 5) / 6
                                                      ? 'right-0'
                                                      : 'left-1/2 -translate-x-1/2',
                                            )}
                                        >
                                            {shortDate(date)} ·{' '}
                                            {scoreFormat.format(averageScore)} /
                                            10
                                        </div>
                                    </>
                                )}
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="absolute inset-0 grid place-items-center px-4 py-5 text-center">
                        <div className="max-w-[34ch]">
                            <p className="text-foreground text-sm leading-5 font-bold">
                                {hasAttempts
                                    ? 'Chưa có điểm luyện tập trong kỳ này'
                                    : 'Chưa có hoạt động trong kỳ này'}
                            </p>
                            <p className="mt-1 text-xs leading-[1.4] text-[#514a6e]">
                                {hasAttempts
                                    ? 'Điểm sẽ xuất hiện sau khi câu trả lời được đánh giá.'
                                    : 'Hãy chọn khoảng thời gian khác hoặc bắt đầu luyện tập.'}
                            </p>
                        </div>
                    </div>
                )}
            </div>
            {hasScores && labels.length > 0 && (
                <div
                    aria-hidden="true"
                    className="relative mt-2 ml-7 h-4 shrink-0 text-[11px] leading-4 font-semibold text-[#514a6e] tabular-nums sm:text-xs"
                >
                    {labels.map((index) => (
                        <time
                            key={daily[index].date}
                            dateTime={daily[index].date}
                            className={cn(
                                'absolute whitespace-nowrap',
                                daily.length <= 7 ||
                                    (index > 0 && index < daily.length - 1)
                                    ? '-translate-x-1/2'
                                    : index === 0
                                      ? ''
                                      : '-translate-x-full',
                            )}
                            style={{
                                left: `${((index + 0.5) / daily.length) * 100}%`,
                            }}
                        >
                            {shortDate(daily[index].date)}
                        </time>
                    ))}
                </div>
            )}
        </figure>
    );
}
