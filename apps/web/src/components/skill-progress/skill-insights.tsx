import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Radar, Search } from 'lucide-react';
import {
    getSkillOverview,
    getSkillTargets,
    skillProgressKeys,
    type SkillPeriod,
    type SkillSummary,
} from '@/services/skill-progress.service';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';

const logos: Record<string, string> = {
    react: 'react',
    'react.js': 'react',
    typescript: 'typescript',
    angular: 'angular',
    postgresql: 'postgresql',
    docker: 'docker',
    'node.js': 'nodejs',
    redis: 'redis',
    javascript: 'javascript',
    'vue.js': 'vue',
    python: 'python',
    git: 'git',
    java: 'java',
    go: 'go',
    kubernetes: 'kubernetes',
    mysql: 'mysql',
    'next.js': 'nextjs',
};
const card =
    'min-w-0 rounded-[18px] bg-card p-5 shadow-[0_2px_4px_#32205e0a,0_7px_18px_-12px_#49347c55]';
const kinds = {
    technology: 'Công nghệ',
    topic: 'Chủ đề',
    competency: 'Năng lực phỏng vấn',
};
const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const key = (s: string) =>
    s.normalize('NFKC').trim().toLocaleLowerCase('vi').replace(/\s+/g, ' ');
export const skillLogo = (s: SkillSummary) =>
    s.kind === 'technology' ? logos[key(s.label)] : undefined;
export function SkillRadar({
    skills,
    days,
}: {
    skills: SkillSummary[];
    days: SkillPeriod;
}) {
    const [selected, setSelected] = useState<string>();
    const [active, setActive] = useState<string>();
    const groups = (Object.keys(kinds) as SkillSummary['kind'][])
        .map((kind) => ({
            kind,
            rows: skills
                .filter((s) => s.kind === kind && s.current.score !== null)
                .sort(
                    (a, b) =>
                        b.current.count - a.current.count ||
                        a.label.localeCompare(b.label, 'vi'),
                ),
        }))
        .sort((a, b) => b.rows.length - a.rows.length);
    const group = groups.find((g) => g.kind === selected) ?? groups[0];
    const axes = group.rows.slice(0, 8);
    const point = (i: number, r: number) => {
        const angle = (i * 2 * Math.PI) / axes.length;
        return [140 + Math.sin(angle) * r, 140 - Math.cos(angle) * r] as const;
    };
    return (
        <section className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-lg font-extrabold">
                    <Radar className="text-primary size-5" />
                    Biểu đồ năng lực
                </h2>
                <Select value={group.kind} onValueChange={setSelected}>
                    <SelectTrigger
                        aria-label="Nhóm biểu đồ"
                        className="sm:w-56!"
                    >
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {groups.map((g) => (
                            <SelectItem key={g.kind} value={g.kind}>
                                {kinds[g.kind]}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            {axes.length < 3 ? (
                <p className="text-muted-foreground my-6 text-sm">
                    Cần ít nhất 3 kỹ năng cùng nhóm, mỗi kỹ năng có từ 2 căn cứ
                    trong kỳ. Hiện có {axes.length} kỹ năng đủ điểm.
                </p>
            ) : (
                <>
                    <p className="text-muted-foreground mt-2 text-sm">
                        Thang điểm 10 · {axes.length} kỹ năng có nhiều căn cứ
                        nhất trong kỳ
                    </p>
                    <div className="@container">
                        <div className="grid items-center gap-4 pt-3">
                            <div className="relative mx-auto my-3 aspect-[1.52] w-full max-w-[496px]">
                                <svg
                                    viewBox="0 0 280 280"
                                    aria-hidden
                                    className="text-primary absolute inset-0 m-auto size-full scale-[.87]"
                                >
                                    {[2, 4, 6, 8, 10].map((r) => (
                                        <polygon
                                            key={r}
                                            points={axes
                                                .map((_, i) =>
                                                    point(i, r * 11).join(','),
                                                )
                                                .join(' ')}
                                            fill="currentColor"
                                            fillOpacity=".025"
                                            stroke="currentColor"
                                            strokeOpacity=".16"
                                        />
                                    ))}
                                    {axes.map((s, i) => (
                                        <line
                                            key={s.id}
                                            x1="140"
                                            y1="140"
                                            x2={point(i, 110)[0]}
                                            y2={point(i, 110)[1]}
                                            stroke="currentColor"
                                            strokeOpacity=".2"
                                        />
                                    ))}
                                    <polygon
                                        points={axes
                                            .map((s, i) =>
                                                point(
                                                    i,
                                                    s.current.score! * 11,
                                                ).join(','),
                                            )
                                            .join(' ')}
                                        fill="currentColor"
                                        fillOpacity=".19"
                                        stroke="currentColor"
                                        strokeWidth="2.5"
                                    />
                                    {axes.map((s, i) => {
                                        const [x, y] = point(
                                            i,
                                            s.current.score! * 11,
                                        );

                                        return (
                                            <g
                                                key={s.id}
                                                onMouseEnter={() =>
                                                    setActive(s.id)
                                                }
                                                onMouseLeave={() =>
                                                    setActive(undefined)
                                                }
                                            >
                                                <title>
                                                    {s.label} ·{' '}
                                                    {number.format(
                                                        s.current.score!,
                                                    )}
                                                    /10 · {s.current.count} căn
                                                    cứ
                                                </title>
                                                <circle
                                                    cx={x}
                                                    cy={y}
                                                    r={active === s.id ? 7 : 4}
                                                    fill="white"
                                                    stroke="currentColor"
                                                    strokeWidth="2.5"
                                                />
                                            </g>
                                        );
                                    })}
                                </svg>
                                {axes.map((s, i) => {
                                    const [x, y] = point(i, 148);
                                    const logo = skillLogo(s);
                                    return (
                                        <Link
                                            key={s.id}
                                            title={
                                                s.label +
                                                ' · ' +
                                                number.format(
                                                    s.current.score!,
                                                ) +
                                                '/10'
                                            }
                                            aria-label={
                                                s.label +
                                                ' · ' +
                                                number.format(
                                                    s.current.score!,
                                                ) +
                                                '/10'
                                            }
                                            href={`/skill-progress/${s.id}?days=${days}`}
                                            onFocus={() => setActive(s.id)}
                                            onBlur={() => setActive(undefined)}
                                            onMouseEnter={() => setActive(s.id)}
                                            onMouseLeave={() =>
                                                setActive(undefined)
                                            }
                                            style={{
                                                left:
                                                    50 +
                                                    ((x - 140) * 0.87) /
                                                        2.8 /
                                                        1.39 +
                                                    '%',
                                                top:
                                                    50 +
                                                    ((y - 140) * 0.87) / 2.8 +
                                                    '%',
                                            }}
                                            className={`focus-visible:outline-primary absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-xl text-center text-xs font-bold ${active === s.id ? 'text-primary bg-primary/10' : ''}`}
                                        >
                                            {logo ? (
                                                <span className="bg-card grid size-8 place-items-center rounded-xl shadow-sm sm:size-10">
                                                    <Image
                                                        width={24}
                                                        height={24}
                                                        className="size-5 sm:size-6"
                                                        alt=""
                                                        src={`/icons/skills/${logo}.svg`}
                                                    />
                                                </span>
                                            ) : (
                                                <span className="line-clamp-2 w-[22cqw] max-w-28 text-[11px] leading-tight wrap-anywhere sm:text-sm">
                                                    {s.label}
                                                </span>
                                            )}
                                        </Link>
                                    );
                                })}
                            </div>
                            <ol className="grid gap-x-4 gap-y-1 @min-[420px]:grid-cols-2">
                                {axes.map((s) => (
                                    <li key={s.id}>
                                        <Link
                                            href={`/skill-progress/${s.id}?days=${days}`}
                                            onMouseEnter={() => setActive(s.id)}
                                            onMouseLeave={() =>
                                                setActive(undefined)
                                            }
                                            onFocus={() => setActive(s.id)}
                                            onBlur={() => setActive(undefined)}
                                            className={`focus-visible:outline-primary grid grid-cols-[minmax(0,1fr)_24%_3.5rem] items-center gap-2 rounded-xl p-2 text-sm font-semibold ${active === s.id ? 'bg-primary/10' : ''}`}
                                        >
                                            <span className="wrap-anywhere">
                                                {s.label}
                                            </span>
                                            <span className="bg-primary/10 h-2 overflow-hidden rounded-full">
                                                <span
                                                    className="bg-primary block h-full rounded-full"
                                                    style={{
                                                        width:
                                                            s.current.score! *
                                                                10 +
                                                            '%',
                                                    }}
                                                />
                                            </span>
                                            <strong className="text-right tabular-nums">
                                                {number.format(
                                                    s.current.score!,
                                                )}
                                                /10
                                            </strong>
                                        </Link>
                                    </li>
                                ))}
                            </ol>
                        </div>
                    </div>
                </>
            )}
        </section>
    );
}

export function SkillGap({ days }: { days: SkillPeriod }) {
    const [id, setId] = useState('');
    const jobs = useQuery({
        queryKey: ['skill-progress', 'targets'],
        queryFn: getSkillTargets,
        staleTime: 0,
    });
    const overview = useQuery({
        queryKey: skillProgressKeys.overview(days),
        queryFn: () => getSkillOverview(days),
        staleTime: 0,
    });
    if (jobs.isError || overview.isError)
        return (
            <section role="alert" className={card}>
                Không thể tải dữ liệu đối chiếu.{' '}
                <Button
                    onClick={() => {
                        if (jobs.isError) void jobs.refetch();
                        if (overview.isError) void overview.refetch();
                    }}
                >
                    Thử lại
                </Button>
            </section>
        );
    if (jobs.isPending || overview.isPending)
        return (
            <div
                role="status"
                className="bg-card min-h-64 animate-pulse rounded-2xl p-6"
            >
                Đang tải yêu cầu công việc…
            </div>
        );
    const job = jobs.data.find((j) => j.id === id) ?? jobs.data[0];
    if (!job)
        return (
            <section className={card}>
                Bạn chưa có mô tả công việc. Hãy thêm và phân tích JD để đối
                chiếu kỹ năng.
            </section>
        );
    const rows = job.requirements.map((r) => ({
        ...r,
        skills: overview.data.skills.filter(
            (s) => key(s.label) === key(r.label) && s.current.count > 0,
        ),
    }));
    const levels = [
        {
            label: 'Có điểm',
            color: 'bg-primary',
            test: (r: (typeof rows)[number]) =>
                r.skills.some((s) => s.current.score !== null),
        },
        {
            label: 'Ít bằng chứng',
            color: 'bg-amber-400',
            test: (r: (typeof rows)[number]) =>
                r.skills.length > 0 &&
                r.skills.every((s) => s.current.score === null),
        },
        {
            label: 'Chưa có bằng chứng',
            color: 'bg-slate-300',
            test: (r: (typeof rows)[number]) => !r.skills.length,
        },
    ];
    const missing = rows.filter((r) => !r.skills.length).length;
    return (
        <>
            <section className={card}>
                <h2 className="mb-3 text-lg font-extrabold">Vị trí mục tiêu</h2>
                <Select value={job.id} onValueChange={setId}>
                    <SelectTrigger
                        aria-label="Chọn JD"
                        className="w-full max-w-xl"
                    >
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {jobs.data.map((j) => (
                            <SelectItem key={j.id} value={j.id}>
                                {[j.title, j.company]
                                    .filter(Boolean)
                                    .join(' · ')}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </section>
            {!rows.length ? (
                <p className={card}>
                    Chưa có yêu cầu kỹ năng từ bản phân tích JD hiện hành.
                </p>
            ) : (
                <>
                    <section className={card}>
                        <h2 className="text-xl font-extrabold">
                            Mức độ bao phủ yêu cầu JD
                        </h2>
                        <p className="text-muted-foreground mt-1 text-sm">
                            Mỗi yêu cầu được tính một lần. Có điểm chưa đồng
                            nghĩa với đạt yêu cầu.
                        </p>
                        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                            {levels.map((level) => (
                                <span
                                    key={level.label}
                                    className="inline-flex items-center gap-2"
                                >
                                    <span
                                        className={
                                            'size-3 rounded-full ' + level.color
                                        }
                                    />
                                    {level.label}
                                </span>
                            ))}
                        </div>
                        {[true, false].map((required) => {
                            const group = rows.filter(
                                (r) => r.required === required,
                            );
                            if (!group.length) return null;
                            const values = levels.map((level) => ({
                                ...level,
                                count: group.filter(level.test).length,
                            }));
                            return (
                                <div
                                    key={String(required)}
                                    className="mt-5 grid items-center gap-2 sm:grid-cols-[8rem_1fr]"
                                >
                                    <strong>
                                        {required ? 'Bắt buộc' : 'Ưu tiên'} (
                                        {group.length})
                                    </strong>
                                    <div>
                                        <div
                                            aria-hidden
                                            className="flex h-3 overflow-hidden rounded-full"
                                        >
                                            {values.map((v) => (
                                                <span
                                                    key={v.label}
                                                    className={v.color}
                                                    style={{
                                                        width:
                                                            (v.count /
                                                                group.length) *
                                                                100 +
                                                            '%',
                                                    }}
                                                />
                                            ))}
                                        </div>
                                        <p className="text-muted-foreground mt-2 text-sm">
                                            {values
                                                .map(
                                                    (v) =>
                                                        v.label +
                                                        ': ' +
                                                        v.count,
                                                )
                                                .join(' · ')}
                                        </p>
                                    </div>
                                </div>
                            );
                        })}
                    </section>
                    <section className={card}>
                        <h2 className="text-xl font-extrabold">
                            Đối chiếu kỹ năng
                        </h2>
                        <p className="text-muted-foreground mt-1 mb-4 text-sm">
                            {missing} yêu cầu chưa có bằng chứng trùng tên trong
                            kỳ. Điểm phản ánh các lượt đã đánh giá, chưa xác
                            định mức đạt yêu cầu của JD.
                        </p>
                        <ul className="divide-border divide-y">
                            {rows.map((r) => (
                                <li
                                    key={r.label}
                                    className="grid items-center gap-3 py-4 sm:grid-cols-[1fr_1.3fr_auto]"
                                >
                                    <div className="wrap-anywhere">
                                        <strong>{r.label}</strong>
                                        <p className="text-muted-foreground text-sm">
                                            {r.required
                                                ? 'Bắt buộc'
                                                : 'Ưu tiên'}
                                        </p>
                                    </div>
                                    <div>
                                        {r.skills.length
                                            ? r.skills.map((s) => (
                                                  <Link
                                                      key={s.id}
                                                      href={`/skill-progress/${s.id}?days=${days}`}
                                                      className="text-primary flex items-center gap-1 py-1 text-sm font-semibold hover:underline"
                                                  >
                                                      {kinds[s.kind]} ·{' '}
                                                      {s.current.score === null
                                                          ? 'Chưa đủ dữ liệu'
                                                          : number.format(
                                                                s.current.score,
                                                            ) + '/10'}{' '}
                                                      · {s.current.count} căn cứ
                                                      <ArrowUpRight className="size-4" />
                                                  </Link>
                                              ))
                                            : 'Chưa có bằng chứng'}
                                    </div>
                                    <Link
                                        className="text-primary inline-flex items-center gap-2 text-sm font-bold hover:underline"
                                        href={`/questions?q=${encodeURIComponent(r.label)}`}
                                    >
                                        <Search className="size-4" />
                                        Tìm câu hỏi
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </section>
                </>
            )}
            <section className={card}>
                <h2 className="text-lg font-extrabold">
                    Khoảng trống trong CV
                </h2>
                {job.match ? (
                    <>
                        <p className="text-muted-foreground my-2 text-sm">
                            Đối chiếu gần nhất · {job.match.cv}. Thông tin thiếu
                            trong CV chưa phản ánh đầy đủ năng lực của bạn.
                        </p>
                        {job.match.gaps.length ? (
                            <ul className="grid gap-3 md:grid-cols-2">
                                {job.match.gaps.map((g, i) => (
                                    <li
                                        key={i}
                                        className="rounded-xl bg-amber-500/10 p-4 wrap-anywhere"
                                    >
                                        <strong>
                                            {g.name} ·{' '}
                                            {g.importance === 'REQUIRED'
                                                ? 'Bắt buộc'
                                                : 'Ưu tiên'}
                                        </strong>
                                        <p>{g.explanation}</p>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            'Bản đối chiếu chưa ghi nhận khoảng trống.'
                        )}
                    </>
                ) : (
                    'Chưa có kết quả ghép CV phù hợp với phiên bản JD này.'
                )}
            </section>
        </>
    );
}
