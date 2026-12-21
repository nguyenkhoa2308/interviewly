import { ChartLine } from 'lucide-react';
import type {
    ScoreSeries,
    SkillPeriod,
} from '@/services/skill-progress.service';

const dayMs = 86_400_000;
const calendar = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
});
const labelDate = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
});
const pointsFormat = new Intl.NumberFormat('vi-VN', {
    maximumFractionDigits: 1,
});

function ChartSeries({
    series,
    start,
    days,
    previous = false,
    showLabels = false,
}: {
    series: ScoreSeries;
    start: string;
    days: SkillPeriod;
    previous?: boolean;
    showLabels?: boolean;
}) {
    const epoch = Date.parse(calendar.format(new Date(start)));
    const points = series.points
        .map(({ day, average }) => ({
            day,
            average,
            x: (((Date.parse(day) - epoch) / dayMs) * 100) / (days - 1),
            y: 100 - average * 10,
        }))
        .filter(({ x }) => x >= 0 && x <= 100);

    return (
        <>
            {showLabels && points.length > 1 && (
                <span
                    className="from-primary/20 to-primary/0 absolute inset-0 bg-gradient-to-b"
                    style={{
                        clipPath: `polygon(${points[0].x}% 100%, ${points.map(({ x, y }) => `${x}% ${y}%`).join(', ')}, ${points[points.length - 1].x}% 100%)`,
                    }}
                />
            )}
            {points.length > 1 && (
                <svg
                    aria-hidden="true"
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute inset-0 size-full overflow-visible"
                >
                    <polyline
                        points={points
                            .map(({ x, y }) => [x, y].join(','))
                            .join(' ')}
                        fill="none"
                        stroke="currentColor"
                        className={previous ? 'text-gray-400' : 'text-primary'}
                        strokeWidth={previous ? 2 : 2.75}
                        strokeDasharray={previous ? '6 6' : undefined}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        vectorEffect="non-scaling-stroke"
                    />
                </svg>
            )}
            {showLabels &&
                points.length <= 10 &&
                points.map(({ day, x, y, average }) => (
                    <span
                        key={day}
                        className="text-primary absolute hidden -translate-x-1/2 -translate-y-full pb-2 text-xs font-bold sm:block"
                        style={{ left: `${x}%`, top: `${y}%` }}
                    >
                        {pointsFormat.format(average)}
                    </span>
                ))}
            {points.map(({ day, x, y }) => (
                <span
                    key={day}
                    className={`bg-card absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 ${previous ? 'border-gray-400!' : 'border-primary!'}`}
                    style={{ left: `${x}%`, top: `${y}%` }}
                />
            ))}
        </>
    );
}

export function ProgressTrend({
    days,
    start,
    previousStart,
    trend,
    single = false,
}: {
    days: SkillPeriod;
    start: string;
    previousStart: string;
    single?: boolean;
    trend?: { current: ScoreSeries; previous: ScoreSeries };
}) {
    const hasPoints =
        trend &&
        (trend.current.points.length > 0 || trend.previous.points.length > 0);
    const epoch = Date.parse(calendar.format(new Date(start)));
    return (
        <section className="border-primary/8 bg-card/80 min-w-0 rounded-[20px] border p-5 shadow-sm">
            <header className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                    <h2 className="flex items-center gap-2 text-xl font-extrabold tracking-tight">
                        <ChartLine
                            aria-hidden
                            className="text-primary size-5 shrink-0"
                        />
                        {single
                            ? 'Lịch sử điểm đánh giá'
                            : 'Diễn biến điểm trung bình'}
                    </h2>
                    <p className="text-muted-foreground text-sm">
                        Điểm trung bình của các nội dung đánh giá trong mỗi
                        ngày.
                    </p>
                </div>
                {!single && trend?.current.average != null && (
                    <div className="bg-primary/10 text-primary flex items-center gap-3 rounded-xl px-3 py-2 sm:block">
                        <p className="text-xs font-semibold">
                            Trung bình kỳ này
                        </p>
                        <p className="text-xl font-black tabular-nums">
                            {pointsFormat.format(trend.current.average)}/10
                        </p>
                    </div>
                )}
            </header>
            {hasPoints ? (
                <>
                    <div
                        aria-hidden="true"
                        className="text-muted-foreground mt-7 grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-2 text-xs"
                    >
                        <div className="flex h-40 flex-col justify-between text-right tabular-nums">
                            {[10, 8, 6, 4, 2, 0].map((tick) => (
                                <span
                                    key={tick}
                                    className="relative flex h-0 items-center justify-end leading-none"
                                >
                                    {tick}
                                </span>
                            ))}
                        </div>
                        <div className="min-w-0 pr-2">
                            <div className="relative h-40">
                                {[0, 20, 40, 60, 80, 100].map((tick) => (
                                    <span
                                        key={tick}
                                        className="border-primary/10 absolute inset-x-0 border-t"
                                        style={{ top: `${tick}%` }}
                                    />
                                ))}
                                {!single && (
                                    <ChartSeries
                                        series={trend.previous}
                                        start={previousStart}
                                        days={days}
                                        previous
                                    />
                                )}
                                <ChartSeries
                                    series={trend.current}
                                    start={start}
                                    days={days}
                                    showLabels={single}
                                />
                            </div>
                            <div className="mt-2 flex justify-between tabular-nums">
                                {[0, 1, 2, 3, 4].map((index) => (
                                    <span key={index}>
                                        {labelDate.format(
                                            epoch +
                                                Math.round(
                                                    (index * (days - 1)) / 4,
                                                ) *
                                                    dayMs,
                                        )}
                                    </span>
                                ))}
                            </div>
                        </div>
                    </div>
                    <div className="mt-4 flex flex-wrap justify-center gap-x-6 gap-y-1 text-sm font-semibold">
                        {(
                            [
                                [
                                    single
                                        ? 'Điểm trung bình theo ngày'
                                        : 'Kỳ này',
                                    trend.current,
                                ],
                                ...(!single
                                    ? [['Kỳ trước', trend.previous] as const]
                                    : []),
                            ] as const
                        ).map(([label, series], index) => (
                            <span
                                key={label}
                                className="inline-flex items-center gap-1.5"
                            >
                                <span
                                    aria-hidden="true"
                                    className={`w-6 border-t-[2.5px] ${index ? 'border-dashed border-gray-400!' : 'border-primary!'}`}
                                />
                                {label}
                                {!single &&
                                    ` (TB: ${series.average === null ? '—' : pointsFormat.format(series.average)})`}
                            </span>
                        ))}
                    </div>
                    <details className="text-muted-foreground mt-2 text-xs">
                        <summary className="w-fit cursor-pointer">
                            Dữ liệu điểm theo ngày
                        </summary>
                        {(
                            [
                                [
                                    single
                                        ? 'Điểm trung bình theo ngày'
                                        : 'Kỳ này',
                                    trend.current,
                                ],
                                ...(!single
                                    ? [['Kỳ trước', trend.previous] as const]
                                    : []),
                            ] as const
                        ).map(([label, series]) => (
                            <div key={label} className="mt-2">
                                <p className="font-semibold">{label}</p>
                                {series.points.length ? (
                                    <ul className="mt-1 grid gap-1 sm:grid-cols-2">
                                        {series.points.map(
                                            ({ day, average, count }) => (
                                                <li key={day}>
                                                    {labelDate.format(
                                                        Date.parse(day),
                                                    )}
                                                    :{' '}
                                                    {pointsFormat.format(
                                                        average,
                                                    )}
                                                    /10 ({count} căn cứ)
                                                </li>
                                            ),
                                        )}
                                    </ul>
                                ) : (
                                    <p>Chưa có dữ liệu.</p>
                                )}
                            </div>
                        ))}
                    </details>
                </>
            ) : (
                <p className="text-muted-foreground grid min-h-36 place-items-center text-center text-sm">
                    Chưa có điểm đánh giá để vẽ biểu đồ.
                </p>
            )}
        </section>
    );
}
