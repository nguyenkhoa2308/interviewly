'use client';

import { AnimateIcon } from '@animate-ui/react/icons';
import { ArrowRight } from '@/components/animate-ui/icons/arrow-right';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
    ArrowDownRight,
    ArrowUpRight,
    Info,
    BarChart3,
    CalendarDays,
    ChevronRight,
    CodeXml,
    Crosshair,
    Layers,
    ChartLine,
    Database,
    MessageSquare,
    Search,
    TrendingUp,
} from 'lucide-react';
import Image from 'next/image';
import {
    Dialog,
    DialogContent,
    DialogTitle,
    DialogDescription,
    DialogTrigger,
} from '@/components/ui/dialog';
import { SkillRadar, SkillGap, skillLogo } from './skill-insights';
import { ProgressTrend } from './progress-trend';
import { AppPageHeader } from '@/components/layout/app-page-header';
import { PageBreadcrumb } from '@/components/common/page-breadcrumb';
import { Button } from '@/components/ui/button';
import { ListPagination } from '@/components/ui/list-pagination';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import {
    getSkillDetail,
    getSkillOverview,
    skillPeriod,
    skillProgressKeys,
    type SkillPeriod,
    type SkillSummary,
    type SkillWindow,
} from '@/services/skill-progress.service';

const metricSurface =
    'min-w-0 min-h-24 rounded-[18px] bg-card bg-[linear-gradient(115deg,color-mix(in_srgb,var(--metric-accent)_9%,transparent),transparent_95%)] shadow-[0_2px_4px_#32205e0a,0_7px_18px_-12px_#49347c55]';
const metricTone = {
    purple: '[--metric-accent:var(--primary)]',
    blue: '[--metric-accent:#326bbe] dark:[--metric-accent:#93c5fd]',
    neutral: '[--metric-accent:var(--muted-foreground)]',
    gain: '[--metric-accent:#098359] dark:[--metric-accent:#6ee7b7]',
    focus: '[--metric-accent:#c4610c] dark:[--metric-accent:#fdba74]',
    loss: '[--metric-accent:#cc3457] dark:[--metric-accent:#fda4af]',
};
const metricIcon =
    'size-7 shrink-0 stroke-[2.2] text-[color:var(--metric-accent)]';
const metricTitle =
    'text-foreground text-[17px] leading-7 font-extrabold tracking-tight';
const base = '/skill-progress';
const panel =
    'min-w-0 rounded-[20px] border border-primary/8 bg-card/80 shadow-sm';
const surface = 'min-w-0 rounded-2xl bg-card p-4 shadow-sm sm:p-5';
const kindLabels = {
    competency: 'Năng lực phỏng vấn',
    topic: 'Chủ đề luyện tập',
    technology: 'Công nghệ',
} as const;
const confidenceLabels = {
    INSUFFICIENT: 'Chưa đủ dữ liệu',
    LOW: 'Tin cậy thấp',
    MEDIUM: 'Tin cậy vừa',
    HIGH: 'Tin cậy cao',
} as const;
const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    dateStyle: 'short',
});
const signed = new Intl.NumberFormat('vi-VN', {
    maximumFractionDigits: 2,
    signDisplay: 'exceptZero',
});
const formatScore = (score: number | null) =>
    score === null ? '—' : `${number.format(score)}/10`;

export function SkillProgressPage({
    days,
    id,
    view,
}: {
    days: SkillPeriod;
    id?: string;
    view: 'skills' | 'progress' | 'gap';
}) {
    const router = useRouter();
    const [kind, setKind] = useState<SkillSummary['kind'] | 'all'>('all');
    const returnToProgress = `${base}?view=progress&days=${days}`;
    const periodControl = (
        <Select
            value={String(days)}
            onValueChange={(value) =>
                router.push(
                    id
                        ? `${base}/${id}?days=${skillPeriod(value)}`
                        : `${base}?view=${view}&days=${skillPeriod(value)}`,
                )
            }
        >
            <SelectTrigger
                aria-label="Khoảng thời gian"
                className="border-primary/15 bg-card/80 w-auto min-w-44 rounded-full px-4 shadow-sm"
            >
                <CalendarDays
                    aria-hidden="true"
                    className="text-primary size-4"
                />
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="7">7 ngày gần đây</SelectItem>
                <SelectItem value="30">30 ngày gần đây</SelectItem>
                <SelectItem value="90">90 ngày gần đây</SelectItem>
            </SelectContent>
        </Select>
    );
    return (
        <main className="mx-auto w-full max-w-[1600px] space-y-4 px-4 py-4 sm:px-8">
            <PageBreadcrumb
                items={
                    id
                        ? [
                              {
                                  label: 'Kỹ năng và tiến độ',
                                  href: returnToProgress,
                              },
                              { label: 'Chi tiết kỹ năng' },
                          ]
                        : [{ label: 'Kỹ năng và tiến độ' }]
                }
            />
            {id ? (
                <SkillDetailContent
                    key={`${id}:${days}`}
                    id={id}
                    days={days}
                    periodControl={periodControl}
                />
            ) : (
                <>
                    <AppPageHeader
                        eyebrow="Theo dõi năng lực"
                        title={
                            view === 'skills'
                                ? 'Phân tích kỹ năng'
                                : view === 'gap'
                                  ? 'Khoảng cách kỹ năng'
                                  : 'Tiến độ luyện tập'
                        }
                        description={
                            view === 'gap'
                                ? 'Đối chiếu yêu cầu công việc với kết quả phỏng vấn và luyện tập của bạn.'
                                : view === 'progress'
                                  ? 'So sánh kết quả đánh giá kỹ năng giữa hai kỳ để xem mức độ cải thiện.'
                                  : 'Theo dõi năng lực từ các lượt phỏng vấn và luyện tập đã được đánh giá.'
                        }
                        className="[&_h1]:!mt-1 [&_h1]:!leading-tight [&_p]:!mt-1"
                    />
                    <nav
                        aria-label="Kỹ năng và tiến độ"
                        className="flex flex-wrap items-center justify-between gap-3"
                    >
                        <div className="bg-primary/8 relative isolate grid w-full grid-cols-3 rounded-2xl p-1 sm:w-auto">
                            <span
                                aria-hidden="true"
                                className={cn(
                                    'bg-primary from-primary shadow-primary/20 absolute inset-y-1 left-1 -z-10 w-[calc((100%-8px)/3)] rounded-xl bg-linear-to-br to-violet-700 shadow-md transition-transform duration-300 ease-out motion-reduce:transition-none',
                                    view === 'progress' && 'translate-x-full',
                                    view === 'gap' && 'translate-x-[200%]',
                                )}
                            />
                            {(['skills', 'progress', 'gap'] as const).map(
                                (tab) => (
                                    <Link
                                        key={tab}
                                        aria-current={
                                            tab === view ? 'page' : undefined
                                        }
                                        className={cn(
                                            'focus-visible:outline-primary flex h-11 items-center justify-center gap-2 rounded-xl px-1 text-sm font-bold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 sm:px-7',
                                            tab === view
                                                ? 'text-white'
                                                : 'text-muted-foreground hover:text-primary',
                                        )}
                                        href={`${base}?view=${tab}&days=${days}`}
                                    >
                                        {tab === 'gap' ? (
                                            <Crosshair
                                                aria-hidden
                                                className="hidden size-5 sm:block"
                                            />
                                        ) : tab === 'skills' ? (
                                            <Layers
                                                aria-hidden
                                                className="size-5"
                                            />
                                        ) : (
                                            <ChartLine
                                                aria-hidden
                                                className="size-5"
                                            />
                                        )}
                                        {tab === 'skills'
                                            ? 'Kỹ năng'
                                            : tab === 'gap'
                                              ? 'Skill Gap'
                                              : 'Tiến độ'}
                                    </Link>
                                ),
                            )}
                        </div>
                        {periodControl}
                    </nav>
                    {view === 'gap' ? (
                        <SkillGap days={days} />
                    ) : (
                        <Overview
                            key={`${view}:${days}`}
                            days={days}
                            view={view}
                            kind={kind}
                            setKind={setKind}
                        />
                    )}
                </>
            )}
        </main>
    );
}

function Overview({
    days,
    view,
    kind,
    setKind,
}: {
    days: SkillPeriod;
    view: 'skills' | 'progress';
    kind: SkillSummary['kind'] | 'all';
    setKind: (kind: SkillSummary['kind'] | 'all') => void;
}) {
    const query = useQuery({
        queryKey: skillProgressKeys.overview(days),
        queryFn: () => getSkillOverview(days),
        staleTime: 0,
    });
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const activityHeading = (
        <header className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                Tổng quan hoạt động
            </h2>
        </header>
    );
    if (query.isPending)
        return (
            <>
                {view === 'skills' && activityHeading}
                <Loading />
            </>
        );
    if (query.isError)
        return (
            <>
                {view === 'skills' && activityHeading}
                <State
                    title="Không thể tải dữ liệu kỹ năng."
                    retry={() => void query.refetch()}
                />
            </>
        );
    const { skills, activity, bounds, trend } = query.data;
    const visible = skills.filter(
        (item) =>
            (kind === 'all' || kind === item.kind) &&
            item.label
                .toLocaleLowerCase('vi')
                .includes(search.trim().toLocaleLowerCase('vi')),
    );
    const compare = view === 'progress';
    const pageSize = 5;
    const currentPage = Math.min(
        page,
        Math.max(1, Math.ceil(visible.length / pageSize)),
    );
    const rows = visible.slice(
        (currentPage - 1) * pageSize,
        currentPage * pageSize,
    );
    return (
        <>
            {!compare ? (
                <>
                    {activityHeading}
                    <div className="grid gap-4 sm:grid-cols-2">
                        <ActivityCard
                            icon={MessageSquare}
                            label="Phỏng vấn đã đánh giá"
                            current={activity.current.interviews}
                            previous={activity.previous.interviews}
                        />
                        <ActivityCard
                            icon={BarChart3}
                            practice
                            label="Lượt luyện đã đánh giá"
                            current={activity.current.practice}
                            previous={activity.previous.practice}
                        />
                    </div>
                </>
            ) : (
                <>
                    <div className="grid grid-cols-2 gap-3 xl:grid-cols-[2.5fr_1fr_1fr]">
                        <section
                            className={cn(
                                panel,
                                'col-span-2 p-4 xl:col-span-1',
                            )}
                        >
                            <h2 className="text-xl font-extrabold tracking-tight">
                                So sánh hai kỳ
                            </h2>
                            <dl className="mt-3 grid items-center gap-3 sm:grid-cols-[1fr_auto_1fr]">
                                <div>
                                    <dt className="text-primary text-sm font-semibold">
                                        Kỳ này
                                    </dt>
                                    <dd className="font-extrabold tabular-nums sm:text-lg">
                                        {date.format(
                                            new Date(bounds.currentStart),
                                        )}{' '}
                                        –{' '}
                                        {date.format(new Date(bounds.through))}
                                    </dd>
                                </div>
                                <span className="bg-primary/10 hidden w-fit rounded-lg px-3 py-1 text-xs font-bold sm:block">
                                    so với
                                </span>
                                <div>
                                    <dt className="text-muted-foreground text-sm font-semibold">
                                        Kỳ trước
                                    </dt>
                                    <dd className="font-extrabold tabular-nums sm:text-lg">
                                        {date.format(
                                            new Date(bounds.previousStart),
                                        )}{' '}
                                        –{' '}
                                        {date.format(
                                            new Date(
                                                new Date(
                                                    bounds.currentStart,
                                                ).getTime() - 1,
                                            ),
                                        )}
                                    </dd>
                                </div>
                            </dl>
                            <p className="text-muted-foreground mt-2 flex items-center gap-2 text-sm">
                                <Info
                                    aria-hidden="true"
                                    className="size-4 shrink-0"
                                />{' '}
                                {
                                    skills.filter(({ delta }) => delta !== null)
                                        .length
                                }{' '}
                                nội dung có đủ dữ liệu tương thích ở cả hai kỳ.
                            </p>
                        </section>
                        <TrendSummary
                            count={
                                skills.filter(
                                    ({ delta }) => delta !== null && delta > 0,
                                ).length
                            }
                            improving
                        />
                        <TrendSummary
                            count={
                                skills.filter(
                                    ({ delta }) => delta !== null && delta < 0,
                                ).length
                            }
                        />
                    </div>
                    <div className="grid gap-3 xl:grid-cols-[1.75fr_1fr]">
                        <ProgressTrend
                            days={days}
                            start={bounds.currentStart}
                            previousStart={bounds.previousStart}
                            trend={trend}
                        />
                        <section className={cn(panel, 'p-4')}>
                            <h2 className="text-xl font-extrabold tracking-tight">
                                Thay đổi nổi bật
                            </h2>
                            <div className="mt-3 grid gap-3">
                                <ProgressHighlight
                                    skills={skills}
                                    days={days}
                                    improving
                                />
                                <ProgressHighlight
                                    skills={skills}
                                    days={days}
                                />
                            </div>
                        </section>
                    </div>
                </>
            )}
            {skills.length === 0 ? (
                <State
                    title="Chưa có bằng chứng kỹ năng trong khoảng này."
                    description="Hãy thử khoảng thời gian rộng hơn hoặc hoàn tất một lượt đánh giá."
                />
            ) : (
                <>
                    {!compare && (
                        <div className="grid gap-4 xl:grid-cols-[minmax(0,11fr)_minmax(0,9fr)]">
                            <SkillRadar skills={skills} days={days} />
                            <SkillHighlights
                                key={days}
                                skills={skills}
                                days={days}
                            />
                        </div>
                    )}
                    <section className={cn(panel, 'p-4 sm:p-5')}>
                        <header className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-2.5">
                                <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                                    {view === 'skills'
                                        ? 'Hồ sơ năng lực'
                                        : 'Tiến độ theo nội dung đánh giá'}
                                </h2>
                                <span className="bg-primary/10 text-primary rounded-full px-3 py-1 text-sm font-semibold">
                                    {visible.length} nội dung đánh giá
                                </span>
                            </div>
                            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                                <label className="border-primary/15 bg-card/65 focus-within:ring-primary/35 flex min-w-0 flex-1 items-center gap-2 rounded-full border px-3 shadow-sm focus-within:ring-2 sm:w-64">
                                    <Search
                                        aria-hidden="true"
                                        className="text-muted-foreground size-4 shrink-0"
                                    />
                                    <input
                                        aria-label="Tìm kiếm nội dung đánh giá"
                                        placeholder="Tìm kiếm nội dung đánh giá..."
                                        className="placeholder:text-muted-foreground h-9 w-full min-w-0 bg-transparent text-sm outline-none"
                                        value={search}
                                        onChange={(event) => {
                                            setSearch(event.target.value);
                                            setPage(1);
                                        }}
                                    />
                                </label>
                                <Select
                                    value={kind}
                                    onValueChange={(value) => {
                                        setKind(value as typeof kind);
                                        setPage(1);
                                    }}
                                >
                                    <SelectTrigger
                                        aria-label="Loại kỹ năng"
                                        className="border-primary/15 bg-card/65 w-full rounded-full shadow-sm sm:w-44"
                                    >
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">
                                            Tất cả nhóm
                                        </SelectItem>
                                        {Object.entries(kindLabels).map(
                                            ([key, label]) => (
                                                <SelectItem
                                                    key={key}
                                                    value={key}
                                                >
                                                    {label}
                                                </SelectItem>
                                            ),
                                        )}
                                    </SelectContent>
                                </Select>
                            </div>
                        </header>
                        {visible.length ? (
                            <div className="mt-4">
                                <div
                                    aria-hidden="true"
                                    className={cn(
                                        compare
                                            ? comparisonColumns
                                            : profileColumns,
                                        'bg-primary/6 text-muted-foreground hidden rounded px-3 py-2 text-sm font-bold lg:grid',
                                    )}
                                >
                                    <span>Nội dung đánh giá</span>
                                    {!compare && (
                                        <span className="text-center">
                                            Căn cứ đánh giá
                                        </span>
                                    )}
                                    {compare ? (
                                        <>
                                            <span className="text-primary">
                                                Kỳ này
                                            </span>
                                            <span>Kỳ trước</span>
                                            <span>Mức thay đổi</span>
                                        </>
                                    ) : (
                                        <>
                                            <span>Điểm số</span>
                                            <span>Độ tin cậy</span>
                                        </>
                                    )}
                                </div>
                                <ul className="divide-primary/10 divide-y">
                                    {rows.map((skill) => (
                                        <SkillProfileRow
                                            key={skill.id}
                                            skill={skill}
                                            days={days}
                                            compare={view === 'progress'}
                                        />
                                    ))}
                                </ul>
                                {visible.length > pageSize && (
                                    <ListPagination
                                        page={currentPage}
                                        pageSize={pageSize}
                                        total={visible.length}
                                        itemLabel="nội dung"
                                        onPageChange={setPage}
                                        className="border-primary/10 border-t pt-3"
                                    />
                                )}
                            </div>
                        ) : (
                            <p
                                role="status"
                                className="text-muted-foreground mt-4 text-sm"
                            >
                                Không tìm thấy nội dung đánh giá phù hợp.
                            </p>
                        )}
                    </section>
                </>
            )}
            <AnimateIcon asChild animateOnHover>
                <Link
                    href="/interviews/progress"
                    className={cn(
                        panel,
                        'group hover:bg-primary/5 focus-visible:outline-primary flex items-center gap-3 rounded-2xl px-4 py-3 transition-colors',
                    )}
                >
                    <span className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-xl">
                        <BarChart3 aria-hidden="true" className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                        <h2 className="group-hover:text-primary text-base font-bold tracking-tight">
                            Báo cáo phỏng vấn chuyên sâu
                        </h2>
                        <p className="text-muted-foreground text-sm">
                            Xem phân tích chi tiết từ các buổi phỏng vấn đã đánh
                            giá.
                        </p>
                    </div>
                    <ArrowRight
                        aria-hidden="true"
                        className="text-primary size-5 shrink-0"
                    />
                </Link>
            </AnimateIcon>
        </>
    );
}

const profileColumns =
    'lg:grid-cols-[minmax(0,1.6fr)_minmax(0,.85fr)_minmax(0,1.1fr)_minmax(0,.85fr)_1rem] lg:items-center lg:gap-4';

const comparisonColumns =
    'lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,.78fr)_1rem] lg:items-center lg:gap-4';

function TrendSummary({
    count,
    improving = false,
}: {
    count: number;
    improving?: boolean;
}) {
    const Icon = improving ? TrendingUp : ArrowDownRight;
    return (
        <section
            className={cn(
                metricSurface,
                improving ? metricTone.gain : metricTone.loss,
                'flex flex-wrap items-start gap-3 px-4 py-3.5',
            )}
        >
            <Icon aria-hidden="true" className={metricIcon} />
            <div>
                <h3 className={metricTitle}>
                    {improving ? 'Đang cải thiện' : 'Đang giảm'}
                </h3>
                <p
                    className={cn(
                        'my-1 text-2xl font-extrabold tracking-tight tabular-nums',
                        improving
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400',
                    )}
                >
                    {count}
                </p>
                <p className="text-muted-foreground text-sm">
                    nội dung đánh giá
                </p>
            </div>
        </section>
    );
}

function ProgressHighlight({
    skills,
    days,
    improving = false,
}: {
    skills: SkillSummary[];
    days: SkillPeriod;
    improving?: boolean;
}) {
    const direction = improving ? 1 : -1;
    const skill = skills
        .filter(({ delta }) => delta !== null && delta * direction > 0)
        .sort((a, b) => ((b.delta ?? 0) - (a.delta ?? 0)) * direction)[0];
    const Icon = improving ? TrendingUp : ArrowDownRight;
    return (
        <div
            className={cn(
                'flex items-start gap-3 rounded-xl p-3',
                improving ? 'bg-emerald-500/8' : 'bg-rose-500/8',
            )}
        >
            <Icon
                aria-hidden="true"
                className={cn(
                    'mt-1 size-6 shrink-0',
                    improving
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400',
                )}
            />
            <div className="min-w-0">
                <h3 className="font-extrabold">
                    {improving ? 'Cải thiện nhiều nhất' : 'Giảm nhiều nhất'}
                </h3>
                {skill ? (
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                        <SkillLink skill={skill} days={days} />
                        <ChangeBadge value={skill.delta} />
                        <span className="text-muted-foreground">
                            ({formatScore(skill.previous.score)} →{' '}
                            {formatScore(skill.current.score)})
                        </span>
                    </div>
                ) : (
                    <p className="text-muted-foreground mt-1 text-sm">
                        Chưa có nội dung phù hợp.
                    </p>
                )}
            </div>
        </div>
    );
}

function ChangeBadge({ value }: { value: number | null }) {
    if (value === null)
        return (
            <span
                aria-label="Chưa đủ dữ liệu so sánh"
                className="text-muted-foreground"
            >
                —
            </span>
        );
    const Icon = value > 0 ? ArrowUpRight : ArrowDownRight;
    return (
        <span
            className={cn(
                'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-extrabold tabular-nums',
                value > 0
                    ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300'
                    : value < 0
                      ? 'bg-rose-500/12 text-rose-800 dark:text-rose-300'
                      : 'bg-muted text-muted-foreground',
            )}
        >
            {value !== 0 && <Icon aria-hidden="true" className="size-3.5" />}
            {signed.format(value)}
        </span>
    );
}

function PeriodScore({
    window,
    previous = false,
}: {
    window: SkillWindow;
    previous?: boolean;
}) {
    return (
        <div className="grid min-w-0 gap-1.5 lg:max-w-52">
            <span className="text-muted-foreground block text-xs font-semibold lg:sr-only">
                {previous ? 'Kỳ trước' : 'Kỳ này'}
            </span>
            <strong className="tabular-nums">
                {formatScore(window.score)}
            </strong>
            <div className="h-2.5">
                {window.score !== null && (
                    <ScoreBar
                        full
                        score={window.score}
                        className={
                            previous
                                ? 'bg-gray-400'
                                : 'bg-primary from-primary bg-linear-to-r to-violet-500'
                        }
                    />
                )}
            </div>
            <p className="text-muted-foreground text-xs font-medium">
                {confidenceLabels[window.confidence]}
            </p>
        </div>
    );
}

function SkillProfileRow({
    skill,
    days,
    compare,
}: {
    skill: SkillSummary;
    days: SkillPeriod;
    compare: boolean;
}) {
    const { current, previous, delta } = skill;
    const Icon =
        skill.kind === 'technology'
            ? Database
            : skill.kind === 'competency'
              ? MessageSquare
              : CodeXml;
    return (
        <li>
            <Link
                href={`${base}/${skill.id}?days=${days}`}
                className={cn(
                    compare ? comparisonColumns : profileColumns,
                    'group hover:bg-primary/5 focus-visible:outline-primary grid grid-cols-2 items-start gap-3 rounded-lg px-3 py-3 transition-colors',
                )}
            >
                <div className="col-span-2 flex min-w-0 items-center gap-3 lg:col-span-1">
                    <span className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-xl">
                        <Icon aria-hidden="true" className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                        <span className="group-hover:text-primary block font-extrabold wrap-anywhere">
                            {skill.label}
                        </span>
                        <span className="text-muted-foreground block text-sm">
                            {kindLabels[skill.kind]}
                        </span>
                    </span>
                    <ChevronRight
                        aria-hidden="true"
                        className="text-muted-foreground size-4 lg:hidden"
                    />
                </div>
                {!compare && (
                    <div className="font-bold tabular-nums lg:text-center">
                        <span className="text-muted-foreground text-sm font-medium lg:sr-only">
                            Căn cứ đánh giá:{' '}
                        </span>
                        {current.count}
                    </div>
                )}
                {compare ? (
                    <>
                        <PeriodScore window={current} />
                        <PeriodScore window={previous} previous />
                        <div className="col-span-2 flex items-center text-sm lg:col-span-1">
                            <span className="text-muted-foreground mr-1 text-xs lg:sr-only">
                                Thay đổi:{' '}
                            </span>
                            <ChangeBadge value={delta} />
                        </div>
                    </>
                ) : (
                    <>
                        <div className="grid min-w-0 gap-1.5 lg:max-w-52">
                            <span className="sr-only">Điểm số: </span>
                            <strong className="leading-5 tabular-nums">
                                {formatScore(current.score)}
                            </strong>
                            {current.score !== null && (
                                <ScoreBar
                                    full
                                    score={current.score}
                                    className="bg-primary from-primary bg-linear-to-r to-violet-500"
                                />
                            )}
                        </div>
                        <div>
                            <span
                                className={cn(
                                    'inline-block rounded-full px-2.5 py-1 text-xs font-bold',
                                    current.confidence === 'INSUFFICIENT'
                                        ? 'bg-muted text-muted-foreground'
                                        : current.confidence === 'HIGH'
                                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                          : 'bg-amber-500/12 text-amber-800 dark:text-amber-300',
                                )}
                            >
                                {confidenceLabels[current.confidence]}
                            </span>
                        </div>
                    </>
                )}
                <ChevronRight
                    aria-hidden="true"
                    className="text-muted-foreground group-hover:text-primary hidden size-4 lg:block"
                />
            </Link>
        </li>
    );
}

function ScoreBar({
    score,
    className,
    full = false,
}: {
    score: number;
    className?: string;
    full?: boolean;
}) {
    return (
        <span
            aria-hidden="true"
            className={cn(
                'bg-primary/10 block h-2.5 w-full overflow-hidden rounded-full',
                !full && 'max-w-52',
            )}
        >
            <span
                className={cn('block h-full rounded-full', className)}
                style={{ width: `${score * 10}%` }}
            />
        </span>
    );
}

function ActivityCard({
    icon: Icon,
    practice = false,
    label,
    current,
    previous,
}: {
    icon: typeof BarChart3;
    practice?: boolean;
    label: string;
    current: number;
    previous: number;
}) {
    return (
        <section
            className={cn(
                metricSurface,
                practice ? metricTone.purple : metricTone.blue,
                'flex items-start gap-3 px-4 py-3.5',
            )}
        >
            <Icon aria-hidden="true" className={metricIcon} />
            <div className="min-w-0">
                <h3 className={metricTitle}>{label}</h3>
                <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums">
                    <strong className="text-2xl font-extrabold tracking-tight">
                        {current}
                    </strong>
                    <span className="text-muted-foreground text-sm font-medium">
                        Kỳ trước: {previous}
                    </span>
                    {current !== previous && (
                        <span
                            className={cn(
                                'inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-bold',
                                current > previous
                                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
                            )}
                        >
                            {current > previous ? (
                                <ArrowUpRight aria-hidden className="size-4" />
                            ) : (
                                <ArrowDownRight
                                    aria-hidden
                                    className="size-4"
                                />
                            )}
                            {current > previous ? '+' : ''}
                            {current - previous}
                        </span>
                    )}
                </div>
            </div>
        </section>
    );
}

function SkillLink({
    skill,
    days,
}: {
    skill: SkillSummary;
    days: SkillPeriod;
}) {
    return (
        <Link
            href={`${base}/${skill.id}?days=${days}`}
            className="hover:text-primary rounded-sm font-bold wrap-anywhere"
        >
            {skill.label}
        </Link>
    );
}

const fullDate = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
});
const evidenceColumns =
    'lg:grid-cols-[minmax(0,3fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,.85fr)_1rem]';

function SkillDetailContent({
    id,
    days,
    periodControl,
}: {
    id: string;
    days: SkillPeriod;
    periodControl: ReactNode;
}) {
    const [page, setPage] = useState(1);
    const detail = useQuery({
        queryKey: skillProgressKeys.detail(id, days, page),
        queryFn: () => getSkillDetail(id, days, page),
        staleTime: 0,
        placeholderData: (previous, query) =>
            query?.queryKey[2] === id && query.queryKey[3] === days
                ? previous
                : undefined,
    });
    if (detail.isPending || detail.isError)
        return (
            <>
                <AppPageHeader
                    eyebrow="Theo dõi năng lực"
                    title="Chi tiết kỹ năng"
                    actions={periodControl}
                />
                {detail.isPending ? (
                    <Loading />
                ) : (
                    <State
                        title="Không tải được chi tiết kỹ năng."
                        description={`Kỹ năng có thể chưa có bằng chứng trong khoảng ${days} ngày đã chọn.`}
                        retry={() => void detail.refetch()}
                    />
                )}
            </>
        );
    const { skill, bounds, timeline, evidence, pagination } = detail.data;
    const delta = skill.delta;
    const changeColor =
        delta === null || delta === 0
            ? 'text-muted-foreground'
            : delta > 0
              ? 'text-emerald-700 dark:text-emerald-400'
              : 'text-rose-700 dark:text-rose-400';
    const ChangeIcon =
        delta !== null && delta > 0 ? TrendingUp : ArrowDownRight;
    return (
        <>
            <div className="border-primary/12 space-y-2 border-b pb-3">
                <AppPageHeader
                    eyebrow="Theo dõi năng lực"
                    title={skill.label}
                    description={`Theo dõi kết quả đánh giá và sự tiến bộ của bạn về ${skill.label}.`}
                    actions={periodControl}
                    contentClassName="min-w-0 wrap-anywhere"
                    className="[&_h1]:!mt-1 [&_h1]:!leading-tight [&_p]:!mt-1"
                />
                <span className="bg-primary/10 text-primary inline-flex rounded-full px-3 py-1 text-xs font-bold">
                    {kindLabels[skill.kind]}
                </span>
            </div>
            <section aria-labelledby="skill-summary-title">
                <h2
                    id="skill-summary-title"
                    className="mb-2 text-xl font-extrabold tracking-tight"
                >
                    Tổng quan năng lực
                </h2>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <WindowScore
                        label="Điểm kỳ này"
                        value={skill.current}
                        current
                        delta={delta}
                    />
                    <WindowScore label="Điểm kỳ trước" value={skill.previous} />
                    <div
                        className={cn(
                            metricSurface,
                            delta === null || delta === 0
                                ? metricTone.neutral
                                : delta > 0
                                  ? metricTone.gain
                                  : metricTone.loss,
                            'p-4 sm:px-5',
                        )}
                    >
                        <p className="min-h-7 text-base leading-7 font-bold">
                            Mức thay đổi
                        </p>
                        <p
                            className={cn(
                                'mt-2 text-4xl font-extrabold tracking-tight tabular-nums',
                                changeColor,
                            )}
                        >
                            {delta === null ? '—' : signed.format(delta)}
                        </p>
                        <p
                            className={cn(
                                'mt-3 flex items-center gap-2 text-sm font-semibold',
                                changeColor,
                            )}
                        >
                            {delta !== null && delta !== 0 && (
                                <ChangeIcon
                                    aria-hidden="true"
                                    className="size-4"
                                />
                            )}
                            {delta === null
                                ? 'Chưa đủ điều kiện so sánh hai kỳ.'
                                : delta > 0
                                  ? 'Đang cải thiện'
                                  : delta < 0
                                    ? 'Đang giảm'
                                    : 'Ổn định'}
                        </p>
                    </div>
                </div>
            </section>
            <dl
                className={cn(
                    panel,
                    'sm:divide-primary/15 grid gap-2 px-4 py-3 text-sm sm:grid-cols-2 sm:divide-x',
                )}
            >
                <div className="flex flex-wrap gap-x-3">
                    <dt className="text-muted-foreground">Kỳ hiện tại:</dt>
                    <dd className="font-extrabold tabular-nums">
                        {fullDate.format(new Date(bounds.currentStart))} –{' '}
                        {fullDate.format(new Date(bounds.through))}
                    </dd>
                </div>
                <div className="flex flex-wrap gap-x-3 sm:pl-4">
                    <dt className="text-muted-foreground">Kỳ trước:</dt>
                    <dd className="font-extrabold tabular-nums">
                        {fullDate.format(new Date(bounds.previousStart))} –{' '}
                        {fullDate.format(
                            new Date(Date.parse(bounds.currentStart) - 1),
                        )}
                    </dd>
                </div>
            </dl>
            <ProgressTrend
                days={days}
                start={bounds.currentStart}
                previousStart={bounds.previousStart}
                trend={{
                    current: {
                        average: skill.current.score,
                        points: timeline.filter(
                            ({ day }) =>
                                day >=
                                new Date(
                                    Date.parse(bounds.currentStart) +
                                        7 * 3_600_000,
                                )
                                    .toISOString()
                                    .slice(0, 10),
                        ),
                    },
                    previous: { average: null, points: [] },
                }}
                single
            />
            <section
                className={cn(panel, 'p-4 sm:px-5')}
                aria-busy={detail.isFetching}
            >
                <header className="mb-3 flex flex-wrap items-start justify-between gap-2">
                    <div>
                        <h2 className="text-xl font-extrabold tracking-tight">
                            Căn cứ đánh giá
                        </h2>
                        <p className="text-muted-foreground text-sm">
                            Các kết quả được sử dụng để xác định điểm năng lực
                            của bạn.
                        </p>
                    </div>
                    <span className="bg-primary/10 text-primary rounded-full px-3 py-1 text-xs font-bold">
                        {pagination.total} lượt đánh giá
                    </span>
                </header>
                <div
                    aria-hidden="true"
                    className={cn(
                        evidenceColumns,
                        'bg-primary/8 text-muted-foreground hidden gap-3 rounded px-3 py-2 text-sm font-bold lg:grid',
                    )}
                >
                    <span>Nội dung</span>
                    <span>Nguồn</span>
                    <span>Ngày</span>
                    <span>Điểm</span>
                </div>
                <ul className="divide-primary/10 divide-y">
                    {evidence.map((item) => (
                        <li key={`${item.source}:${item.sourceId}`}>
                            <Link
                                className={cn(
                                    evidenceColumns,
                                    'group hover:bg-primary/5 grid grid-cols-2 items-center gap-2 rounded-xl px-3 py-4 text-sm transition-colors lg:gap-3',
                                )}
                                href={
                                    item.source === 'INTERVIEW'
                                        ? `/interviews/${item.sourceId}/report`
                                        : `/practice?attempt=${item.sourceId}`
                                }
                            >
                                <span className="group-hover:text-primary col-span-2 min-w-0 font-bold wrap-anywhere lg:col-span-1 lg:text-base">
                                    {item.label}
                                </span>
                                <span
                                    className={cn(
                                        'inline-flex w-fit items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold',
                                        item.source === 'INTERVIEW'
                                            ? 'bg-primary/10 text-primary'
                                            : 'bg-sky-500/10 text-sky-800 dark:text-sky-300',
                                    )}
                                >
                                    {item.source === 'INTERVIEW' ? (
                                        <MessageSquare
                                            aria-hidden
                                            className="size-4"
                                        />
                                    ) : (
                                        <BarChart3
                                            aria-hidden
                                            className="size-4"
                                        />
                                    )}
                                    {item.source === 'INTERVIEW'
                                        ? 'Phỏng vấn'
                                        : 'Luyện tập'}
                                </span>
                                <span className="text-muted-foreground tabular-nums">
                                    {fullDate.format(new Date(item.occurredAt))}
                                </span>
                                <strong
                                    className={cn(
                                        'tabular-nums',
                                        item.score >= 7
                                            ? 'text-emerald-700 dark:text-emerald-400'
                                            : item.score < 5
                                              ? 'text-rose-700 dark:text-rose-400'
                                              : 'text-foreground',
                                    )}
                                >
                                    {formatScore(item.score)}
                                </strong>
                                <ChevronRight
                                    aria-hidden="true"
                                    className="text-muted-foreground size-4 justify-self-end"
                                />
                            </Link>
                        </li>
                    ))}
                </ul>
                {pagination.total > 0 && (
                    <ListPagination
                        {...pagination}
                        pageSize={pagination.limit}
                        itemLabel="lượt đánh giá"
                        onPageChange={setPage}
                        pending={detail.isPlaceholderData}
                        className="border-primary/10 border-t pt-2"
                    />
                )}
            </section>
        </>
    );
}

function WindowScore({
    label,
    value,
    current = false,
    delta = null,
}: {
    label: string;
    value: SkillWindow;
    current?: boolean;
    delta?: number | null;
}) {
    return (
        <div
            className={cn(
                metricSurface,
                current ? metricTone.purple : metricTone.neutral,
                'p-4 sm:px-5',
            )}
        >
            <div className="flex min-h-6 items-start justify-between gap-2">
                <p className="text-base leading-7 font-bold">{label}</p>
                {current && delta !== null && <ChangeBadge value={delta} />}
            </div>
            <p
                className={cn(
                    'mt-2 text-4xl font-extrabold tracking-tight tabular-nums',
                    current && 'text-primary',
                )}
            >
                {value.score === null ? (
                    '—'
                ) : (
                    <>
                        {number.format(value.score)}{' '}
                        <span className="text-foreground text-base font-semibold">
                            /10
                        </span>
                    </>
                )}
            </p>
            {value.score !== null && (
                <div className="mt-3">
                    <ScoreBar
                        score={value.score}
                        className={current ? 'bg-primary' : 'bg-gray-400'}
                        full
                    />
                </div>
            )}
            <div className="mt-3 flex flex-wrap justify-between gap-x-2 text-sm">
                <span>{value.count} căn cứ đánh giá</span>
                <span
                    className={cn(
                        value.confidence === 'HIGH'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : value.confidence === 'MEDIUM'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-muted-foreground',
                    )}
                >
                    {confidenceLabels[value.confidence]}
                </span>
            </div>
        </div>
    );
}

function Loading() {
    return (
        <div
            role="status"
            aria-label="Đang tải kỹ năng"
            className="grid gap-3 sm:grid-cols-2"
        >
            {[0, 1, 2, 3].map((item) => (
                <div
                    key={item}
                    className={cn(surface, 'h-24 motion-safe:animate-pulse')}
                >
                    <div className="bg-muted h-4 w-2/3 rounded-md" />
                </div>
            ))}
        </div>
    );
}

function State({
    title,
    description,
    retry,
}: {
    title: string;
    description?: string;
    retry?: () => void;
}) {
    return (
        <section className={surface} role={retry ? 'alert' : undefined}>
            <h2 className="text-lg font-extrabold">{title}</h2>
            {description && (
                <p className="text-muted-foreground mt-2 text-sm">
                    {description}
                </p>
            )}
            {retry && (
                <Button variant="outline" className="mt-3" onClick={retry}>
                    Thử lại
                </Button>
            )}
        </section>
    );
}

function SkillHighlights({
    skills,
    days,
}: {
    skills: SkillSummary[];
    days: SkillPeriod;
}) {
    const groups = [
        {
            label: 'Điểm mạnh',
            items: skills.filter(
                ({ current }) => current.score !== null && current.score >= 8,
            ),
        },
        {
            label: 'Cần củng cố',
            items: skills.filter(
                ({ current }) => current.score !== null && current.score < 6,
            ),
        },
    ];

    return (
        <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-1 xl:grid-rows-2">
            {groups.map(({ label, items }, index) => {
                const strong = index === 0;
                const Icon = strong ? TrendingUp : Crosshair;
                const sorted = items.sort(
                    (a, b) =>
                        (strong ? -1 : 1) *
                        (a.current.score! - b.current.score!),
                );
                function list(rows: SkillSummary[], expanded = false) {
                    return (
                        <ul
                            className={
                                expanded
                                    ? 'grid gap-3'
                                    : 'divide-border/60 grid flex-1 divide-y'
                            }
                        >
                            {rows.map((skill) => {
                                const logo = skillLogo(skill);
                                const SymbolIcon =
                                    skill.kind === 'technology'
                                        ? Database
                                        : skill.kind === 'topic'
                                          ? CodeXml
                                          : MessageSquare;
                                return (
                                    <li
                                        key={skill.id}
                                        className={cn(
                                            'group relative grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-3 py-3 text-sm [&_a]:after:absolute [&_a]:after:inset-0',
                                            expanded &&
                                                'bg-card border-primary/10 hover:border-primary/35 focus-within:ring-primary/40 rounded-2xl border px-3 py-4 shadow-xs transition-colors focus-within:ring-2 sm:grid-cols-[2.5rem_minmax(0,1fr)_auto] sm:px-4 sm:text-base',
                                        )}
                                    >
                                        <span
                                            className={cn(
                                                'bg-muted text-muted-foreground grid size-8 place-items-center rounded-lg',
                                                expanded &&
                                                    'bg-primary/5 text-primary self-start sm:size-10 sm:rounded-xl',
                                            )}
                                        >
                                            {logo ? (
                                                <Image
                                                    src={
                                                        '/icons/skills/' +
                                                        logo +
                                                        '.svg'
                                                    }
                                                    alt=""
                                                    width={20}
                                                    height={20}
                                                />
                                            ) : (
                                                <SymbolIcon
                                                    aria-hidden
                                                    className="size-4"
                                                />
                                            )}
                                        </span>
                                        <div className="grid min-w-0 gap-2">
                                            <div>
                                                <SkillLink
                                                    skill={skill}
                                                    days={days}
                                                />
                                                {expanded && (
                                                    <p className="text-muted-foreground mt-1 text-xs leading-5 sm:text-sm">
                                                        {kindLabels[skill.kind]}{' '}
                                                        · {skill.current.count}{' '}
                                                        căn cứ
                                                    </p>
                                                )}
                                            </div>
                                            <div
                                                aria-hidden
                                                className="bg-muted h-1.5 rounded-full"
                                            >
                                                <div
                                                    style={{
                                                        width:
                                                            skill.current
                                                                .score! *
                                                                10 +
                                                            '%',
                                                    }}
                                                    className={cn(
                                                        'h-full rounded-full',
                                                        strong
                                                            ? 'bg-emerald-500'
                                                            : 'bg-orange-400',
                                                    )}
                                                />
                                            </div>
                                        </div>
                                        <span
                                            className={cn(
                                                'flex items-center gap-1 font-bold tabular-nums',
                                                expanded &&
                                                    (strong
                                                        ? 'text-emerald-700 dark:text-emerald-300'
                                                        : 'text-orange-700 dark:text-orange-300'),
                                            )}
                                        >
                                            {number.format(
                                                skill.current.score!,
                                            )}
                                            /10
                                            <ChevronRight
                                                aria-hidden
                                                className="text-muted-foreground size-4 transition-transform group-hover:translate-x-0.5"
                                            />
                                        </span>
                                    </li>
                                );
                            })}
                        </ul>
                    );
                }
                return (
                    <section
                        key={label}
                        className={cn(
                            panel,
                            'flex min-w-0 flex-col p-4 sm:px-5',
                        )}
                    >
                        <header className="flex flex-wrap items-center justify-between gap-2 pb-1">
                            <h2 className="flex items-center gap-2 text-lg font-extrabold">
                                <span
                                    className={cn(
                                        'grid size-9 place-items-center rounded-xl',
                                        strong
                                            ? 'bg-emerald-500/10 text-emerald-600'
                                            : 'bg-orange-500/10 text-orange-600',
                                    )}
                                >
                                    <Icon aria-hidden className="size-5" />
                                </span>
                                {label}
                                <span className="text-muted-foreground text-sm font-semibold">
                                    {items.length}
                                </span>
                            </h2>
                            {items.length > 3 && (
                                <Dialog>
                                    <DialogTrigger asChild>
                                        <button
                                            type="button"
                                            className="text-primary flex items-center gap-1 py-2 text-sm font-bold hover:underline"
                                        >
                                            Xem tất cả
                                            <ChevronRight
                                                aria-hidden
                                                className="size-4"
                                            />
                                        </button>
                                    </DialogTrigger>
                                    <DialogContent
                                        mobileVariant="bottom-sheet"
                                        mobileContentPosition="start"
                                        overlayClassName="bg-slate-950/30 backdrop-blur-[2px]"
                                        closeButtonClassName="bg-card text-foreground border border-primary/10 shadow-xs hover:bg-primary/10 hover:text-primary"
                                        className="bg-muted sm:data-[state=open]:slide-in-from-right sm:data-[state=closed]:slide-out-to-right flex flex-col overflow-hidden p-0 sm:top-0! sm:right-0! sm:left-auto! sm:h-dvh! sm:max-h-none! sm:max-w-[520px]! sm:translate-x-0! sm:translate-y-0! sm:rounded-r-none!"
                                    >
                                        <div
                                            className={cn(
                                                'border-primary/10 to-card shrink-0 border-b bg-linear-to-br px-5 py-6 sm:px-6',
                                                strong
                                                    ? 'from-emerald-500/10'
                                                    : 'from-orange-500/10',
                                            )}
                                        >
                                            <div className="flex items-center gap-3 pr-10">
                                                <span
                                                    className={cn(
                                                        'bg-card grid size-12 shrink-0 place-items-center rounded-2xl shadow-xs',
                                                        strong
                                                            ? 'text-emerald-600'
                                                            : 'text-orange-600',
                                                    )}
                                                >
                                                    <Icon
                                                        aria-hidden
                                                        className="size-6"
                                                    />
                                                </span>
                                                <div>
                                                    <DialogTitle className="text-xl font-extrabold sm:text-2xl">
                                                        {label}
                                                    </DialogTitle>
                                                    <DialogDescription className="mt-1 text-sm">
                                                        {items.length} kỹ năng ·{' '}
                                                        {days} ngày gần đây
                                                    </DialogDescription>
                                                </div>
                                            </div>
                                            <p className="text-foreground/80 mt-4 text-sm leading-6">
                                                {strong
                                                    ? 'Các kỹ năng đạt từ 8/10 điểm, xếp từ cao xuống thấp.'
                                                    : 'Các kỹ năng dưới 6/10 điểm, ưu tiên điểm thấp nhất.'}
                                            </p>
                                        </div>
                                        <div className="bg-primary/[0.025] min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-5">
                                            {list(sorted, true)}
                                        </div>
                                    </DialogContent>
                                </Dialog>
                            )}
                        </header>
                        {items.length ? (
                            list(sorted.slice(0, 3))
                        ) : (
                            <p className="text-muted-foreground my-auto py-5 text-sm">
                                {strong
                                    ? 'Chưa có kỹ năng đạt từ 8 điểm trong kỳ này.'
                                    : 'Chưa có kỹ năng được chấm dưới 6 điểm trong kỳ này.'}
                            </p>
                        )}
                    </section>
                );
            })}
        </div>
    );
}
