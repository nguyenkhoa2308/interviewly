'use client';

import Image from 'next/image';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Popover } from 'radix-ui';
import {
    ChartNoAxesColumnIncreasing,
    Check,
    ChevronDown,
    ClipboardList,
    Layers,
    LayoutGrid,
    Play,
    Search,
    Settings,
    Shuffle,
    Trash2,
} from 'lucide-react';
import { DIFFICULTY_LABELS } from '@/components/question-bank/question-labels';
import { AppPageHeader } from '@/components/layout/app-page-header';
import { Button } from '@/components/ui/button';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useQuestionFilterOptions, useQuestions } from '@/hooks/question-bank';
import { cn } from '@/lib/utils';
import {
    getPracticeTopicGroups,
    type PracticeRoundParams,
    type PracticeTopicGroup,
} from '@/services/practice.service';
import type { QuestionFilterOption } from '@/types/question-bank';

const scopes = [
    {
        value: 'all',
        label: 'Tất cả chủ đề',
        description: 'Luyện tập trên toàn bộ chủ đề có trong hệ thống.',
        icon: LayoutGrid,
    },
    {
        value: 'custom',
        label: 'Chủ đề tùy chọn',
        description: 'Chọn nhóm kiến thức và công nghệ bạn muốn luyện.',
        icon: Layers,
    },
] as const;
const difficulties = [['', 'Tất cả'], ...Object.entries(DIFFICULTY_LABELS)] as [
    NonNullable<PracticeRoundParams['difficulty']> | '',
    string,
][];
const sizes = [1, 3, 5, 10] as const;
const settingTitle =
    'mb-2.5 text-base leading-tight font-extrabold text-foreground';
const option =
    'border-[#e4def2] hover:border-primary/30 has-checked:border-[#d2befb] has-checked:bg-[#ede5fc] has-focus-visible:outline-primary flex cursor-pointer items-center rounded-xl border transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 motion-reduce:transition-none';
const radioMark =
    'border-[#c8bfdf] group-has-checked:border-primary group-has-checked:bg-primary grid shrink-0 place-items-center rounded-full border-2 text-primary-foreground before:size-1.5 before:rounded-full before:bg-current before:opacity-0 group-has-checked:before:opacity-100';
const iconTile =
    'bg-primary/10 text-primary grid shrink-0 place-items-center rounded-[14px]';

const technologyField =
    'group border-input bg-background text-foreground focus-visible:border-primary focus-visible:ring-primary/15 data-[state=open]:border-primary flex h-10 w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 text-left text-sm font-medium shadow-xs outline-none focus-visible:ring-3 disabled:cursor-default disabled:opacity-50';

export function PracticeRandomSetup({
    onStart,
}: {
    onStart: (params: PracticeRoundParams) => void;
}) {
    const [scope, setScope] = useState<(typeof scopes)[number]['value']>('all');
    const [group, setGroup] = useState<PracticeTopicGroup>();
    const [technologies, setTechnologies] = useState<QuestionFilterOption[]>(
        [],
    );
    const [unseen, setUnseen] = useState(false);
    const [difficulty, setDifficulty] =
        useState<(typeof difficulties)[number][0]>('');
    const [size, setSize] = useState<(typeof sizes)[number]>(5);
    const custom = scope === 'custom';
    const round: PracticeRoundParams = {
        topicGroup: custom ? group?.key : undefined,
        technologies:
            custom && group && technologies.length
                ? technologies.map(({ value }) => value).sort()
                : undefined,
        practiced: unseen ? false : undefined,
        difficulty: difficulty || undefined,
        size,
    };
    const available = useQuestions({
        page: 1,
        limit: 1,
        topicGroup: round.topicGroup,
        technologies: round.technologies,
        practiced: round.practiced,
        difficulty: round.difficulty,
    });
    const availableCount =
        available.isPlaceholderData || available.isError
            ? undefined
            : available.data?.pagination.total;
    const groups = useQuery({
        queryKey: ['practice', 'topic-groups'],
        queryFn: getPracticeTopicGroups,
        enabled: custom,
    });
    const scopeSummary = (custom && group?.label) || 'Tất cả chủ đề';
    const roundSummary = [
        `${size} câu hỏi`,
        difficulty ? DIFFICULTY_LABELS[difficulty] : 'Tất cả độ khó',
        scopeSummary,
        ...(unseen ? ['Chỉ câu chưa từng luyện'] : []),
    ].join(' · ');
    const technologySummary =
        custom && group
            ? technologies.map(({ label }) => label).join(', ') ||
              'Tất cả công nghệ'
            : undefined;

    return (
        <div className="@container/random min-w-0 space-y-4 sm:space-y-5">
            <AppPageHeader
                eyebrow={
                    <span className="inline-flex items-center gap-2.5">
                        <span className="bg-primary/12 text-primary grid size-7 place-items-center rounded-[9px]">
                            <Shuffle
                                aria-hidden="true"
                                className="size-4"
                                strokeWidth={2.5}
                            />
                        </span>
                        Random Practice
                    </span>
                }
                title="Luyện tập ngẫu nhiên"
                description="Thử sức với những câu hỏi bất kỳ, khám phá kiến thức mới và tự tin hơn qua mỗi buổi luyện tập."
                className="min-h-36 justify-center rounded-[22px] px-5 py-5 sm:px-8 lg:items-center lg:justify-start @min-[650px]/random:min-h-48 @min-[1050px]/random:px-11"
                contentClassName="w-full max-w-[29rem] [&>p:last-child]:leading-relaxed [&>p:last-child]:text-slate-600 @min-[650px]/random:w-[57%]"
                decoration={
                    <>
                        <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] bg-[radial-gradient(ellipse_at_76%_46%,#faf3ff_0%,#f1e6fe_24%,transparent_54%),linear-gradient(108deg,#f5effd_0%,#efe6fb_43%,#e5d5fb_100%)]"
                        >
                            <div className="absolute top-[53%] left-[28%] h-[320%] w-[128%] rounded-[50%] bg-[linear-gradient(112deg,#d9c0f7_8%,#e7d3fc_55%,#dec7f8_100%)]" />
                            <div className="absolute top-[30%] left-[57%] h-[290%] w-[142%] rounded-[50%] bg-[linear-gradient(148deg,#faf3ff_7%,#f1e5fc_40%,#e8d8fa_78%)] opacity-85" />
                            <div className="absolute right-[4%] bottom-[-9px] hidden h-6 w-1/3 rounded-[50%] bg-[#a879e5]/23 blur-[7px] @min-[650px]/random:block @min-[1050px]/random:right-[11%]" />
                        </div>
                        <Image
                            src="/images/practice/practice-random-hero.png"
                            alt=""
                            width={1774}
                            height={887}
                            loading="eager"
                            sizes="(min-width: 1200px) 420px, (min-width: 650px) 42vw, 0px"
                            className="pointer-events-none absolute right-[2%] bottom-0.5 hidden h-auto w-[42%] max-w-[420px] select-none @min-[650px]/random:block @min-[1050px]/random:right-[13%]"
                        />
                    </>
                }
            />
            <form
                className="border-primary/8 min-w-0 rounded-[22px] border bg-[#faf9fd] p-4 shadow-[0_2px_5px_#5e3bb513,0_10px_17px_-8px_#8052d748] sm:px-5 sm:pt-3 sm:pb-6"
                onSubmit={(event) => {
                    event.preventDefault();
                    if (availableCount !== 0) onStart(round);
                }}
            >
                <header className="mb-5 flex items-center gap-3.5 sm:gap-4">
                    <span
                        className={cn(
                            iconTile,
                            'size-11 rounded-xl sm:size-13',
                        )}
                    >
                        <Settings
                            aria-hidden="true"
                            className="size-6 sm:size-7"
                            strokeWidth={2.4}
                        />
                    </span>
                    <div className="min-w-0">
                        <h2 className="text-foreground text-xl leading-tight font-extrabold tracking-tight sm:text-[22px]">
                            Thiết lập buổi luyện tập
                        </h2>
                        <p className="text-muted-foreground mt-1 text-sm font-medium">
                            Tùy chỉnh nội dung luyện tập phù hợp với mục tiêu
                            của bạn.
                        </p>
                    </div>
                </header>
                <div className="grid min-w-0 gap-4 @min-[800px]/random:grid-cols-[minmax(0,1.09fr)_minmax(0,1fr)] @min-[800px]/random:gap-6.5">
                    <div className="min-w-0 space-y-3 @min-[800px]/random:pt-1">
                        <fieldset className="min-w-0">
                            <legend className={settingTitle}>
                                Phạm vi câu hỏi
                            </legend>
                            <div className="grid gap-2.5 sm:gap-3.5">
                                {scopes.map(
                                    ({
                                        value,
                                        label,
                                        description,
                                        icon: Icon,
                                    }) => (
                                        <label
                                            key={value}
                                            className={cn(
                                                option,
                                                'group min-h-16 gap-3 rounded-[15px] px-3.5 py-2 has-checked:border-[#b89afa] sm:min-h-[72px] sm:gap-5 sm:px-5',
                                            )}
                                        >
                                            <input
                                                className="sr-only"
                                                type="radio"
                                                name="practice-scope"
                                                checked={scope === value}
                                                onChange={() => setScope(value)}
                                            />
                                            <Icon
                                                aria-hidden="true"
                                                className="text-primary size-6 shrink-0 sm:size-8"
                                                strokeWidth={2.2}
                                            />
                                            <span className="min-w-0 flex-1">
                                                <span className="text-foreground block text-base leading-snug font-extrabold sm:text-[17px]">
                                                    {label}
                                                </span>
                                                <span className="text-muted-foreground mt-0.5 block text-sm leading-snug font-medium">
                                                    {description}
                                                </span>
                                            </span>
                                            <span
                                                aria-hidden="true"
                                                className={cn(
                                                    radioMark,
                                                    'size-5',
                                                )}
                                            />
                                        </label>
                                    ),
                                )}
                            </div>
                        </fieldset>
                        <div
                            className={cn(
                                '@container/topic-scope',
                                !custom && 'invisible',
                            )}
                            aria-hidden={!custom}
                            inert={!custom}
                        >
                            <div className="grid gap-3 @min-[380px]/topic-scope:grid-cols-2">
                                <div className="min-w-0 space-y-1.5">
                                    <p className="text-sm font-bold">Chủ đề</p>
                                    {custom && groups.isError ? (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            className="h-10 w-full justify-start !rounded-lg"
                                            onClick={() =>
                                                void groups.refetch()
                                            }
                                        >
                                            Tải lại chủ đề
                                        </Button>
                                    ) : (
                                        <Select
                                            value={group?.key ?? 'all'}
                                            onValueChange={(value) => {
                                                setGroup(
                                                    groups.data?.find(
                                                        ({ key }) =>
                                                            key === value,
                                                    ),
                                                );
                                                setTechnologies([]);
                                            }}
                                            disabled={
                                                !custom || !groups.data?.length
                                            }
                                        >
                                            <SelectTrigger
                                                aria-label="Chủ đề"
                                                className="h-10 min-w-0 rounded-lg [&_[data-slot=select-value]]:truncate"
                                            >
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="all">
                                                    Tất cả chủ đề
                                                </SelectItem>
                                                {groups.data?.map(
                                                    ({ key, label }) => (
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
                                    )}
                                </div>
                                <div className="min-w-0 space-y-1.5">
                                    <p className="text-sm font-bold">
                                        Công nghệ
                                    </p>
                                    {custom && group ? (
                                        <RandomTechnologyPicker
                                            key={group.key}
                                            group={group.key}
                                            selection={technologies}
                                            onChange={setTechnologies}
                                        />
                                    ) : (
                                        <button
                                            type="button"
                                            className={technologyField}
                                            aria-label="Công nghệ: Tất cả công nghệ"
                                            title="Chọn một chủ đề để lọc theo công nghệ"
                                            disabled
                                        >
                                            Tất cả công nghệ
                                            <ChevronDown
                                                aria-hidden="true"
                                                className="size-4 shrink-0"
                                            />
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="@container/filters flex min-w-0 flex-col gap-4.5 border-t border-[#e2dcef] pt-4 @min-[800px]/random:border-t-0 @min-[800px]/random:border-l @min-[800px]/random:pt-0 @min-[800px]/random:pb-1.5 @min-[800px]/random:pl-7.5">
                        <section>
                            <h3 className={settingTitle}>Bộ lọc câu hỏi</h3>
                            <label className="group flex w-fit cursor-pointer items-center gap-3 py-1">
                                <input
                                    className="sr-only"
                                    type="checkbox"
                                    role="switch"
                                    checked={unseen}
                                    onChange={(event) =>
                                        setUnseen(event.target.checked)
                                    }
                                />
                                <span
                                    aria-hidden="true"
                                    className="group-has-checked:bg-primary group-has-focus-visible:outline-primary relative inline-flex h-7 w-[52px] shrink-0 items-center rounded-full bg-[#ebe7f7] transition-colors group-has-focus-visible:outline-2 group-has-focus-visible:outline-offset-2 motion-reduce:transition-none"
                                >
                                    <span className="absolute left-0.5 size-6 rounded-full bg-white shadow-sm transition-transform group-has-checked:translate-x-6 motion-reduce:transition-none" />
                                </span>
                                <span>
                                    <span className="text-foreground block text-sm font-extrabold sm:text-base">
                                        Chỉ lấy câu hỏi chưa từng luyện
                                    </span>
                                    <span className="text-muted-foreground mt-0.5 block text-sm font-medium">
                                        Không lặp lại những câu hỏi bạn đã luyện
                                        trước đó.
                                    </span>
                                </span>
                            </label>
                        </section>
                        <fieldset className="min-w-0">
                            <legend className={settingTitle}>Độ khó</legend>
                            <div className="grid grid-cols-2 gap-2 @min-[385px]/filters:grid-cols-4">
                                {difficulties.map(([value, label]) => (
                                    <label
                                        key={value}
                                        className={cn(
                                            option,
                                            'has-checked:text-primary min-h-[42px] justify-center gap-1.5 rounded-[13px] px-2 py-1.5 text-center text-sm leading-tight font-bold',
                                        )}
                                    >
                                        <input
                                            className="sr-only"
                                            type="radio"
                                            name="practice-difficulty"
                                            checked={difficulty === value}
                                            onChange={() =>
                                                setDifficulty(value)
                                            }
                                        />
                                        <ChartNoAxesColumnIncreasing
                                            aria-hidden="true"
                                            className="size-4 shrink-0"
                                        />
                                        {label}
                                    </label>
                                ))}
                            </div>
                        </fieldset>
                        <fieldset className="min-w-0">
                            <legend className={settingTitle}>
                                Số câu luyện
                            </legend>
                            <div className="grid grid-cols-2 gap-2 @min-[385px]/filters:grid-cols-4">
                                {sizes.map((value) => (
                                    <label
                                        key={value}
                                        className={cn(
                                            option,
                                            'group has-checked:text-primary min-h-[42px] justify-center gap-2 rounded-[13px] px-2 py-1.5 text-sm font-bold',
                                        )}
                                    >
                                        <input
                                            className="sr-only"
                                            type="radio"
                                            name="practice-size"
                                            checked={size === value}
                                            onChange={() => setSize(value)}
                                        />
                                        <span
                                            aria-hidden="true"
                                            className={cn(radioMark, 'size-4')}
                                        />
                                        {value} câu
                                    </label>
                                ))}
                            </div>
                        </fieldset>
                    </div>
                </div>
                <footer className="mt-5 flex flex-col gap-3 border-t border-[#e2dcef] pt-4 sm:mt-8 sm:flex-row sm:items-center sm:justify-between sm:pt-5">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span
                            className={cn(
                                iconTile,
                                'size-11 rounded-xl sm:size-13',
                            )}
                        >
                            <ClipboardList
                                aria-hidden="true"
                                className="size-6"
                                strokeWidth={2.3}
                            />
                        </span>
                        <div className="min-w-0" aria-live="polite">
                            <p className="text-muted-foreground text-sm font-medium">
                                Buổi luyện tập của bạn
                            </p>
                            <p
                                className="text-foreground mt-0.5 line-clamp-2 min-h-10 text-sm leading-5 font-extrabold [overflow-wrap:anywhere] sm:line-clamp-1 sm:min-h-0"
                                title={
                                    technologySummary
                                        ? `${roundSummary} · ${technologySummary}`
                                        : roundSummary
                                }
                            >
                                {roundSummary}
                                {technologySummary && (
                                    <>
                                        {' · '}
                                        <span className="text-primary">
                                            {technologySummary}
                                        </span>
                                    </>
                                )}
                            </p>
                            <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
                                {availableCount === undefined
                                    ? available.isError
                                        ? 'Chưa tải được số câu phù hợp.'
                                        : 'Đang kiểm tra số câu phù hợp…'
                                    : availableCount === 0
                                      ? 'Không có câu phù hợp. Hãy đổi bộ lọc.'
                                      : availableCount < size
                                        ? `Có ${availableCount} câu phù hợp. Phiên sẽ ngắn hơn số câu đã chọn.`
                                        : `${availableCount} câu phù hợp với thiết lập.`}
                            </p>
                            {available.isError && (
                                <Button
                                    type="button"
                                    variant="link"
                                    size="sm"
                                    className="h-auto px-0"
                                    onClick={() => void available.refetch()}
                                >
                                    Thử lại số câu
                                </Button>
                            )}
                        </div>
                    </div>
                    <Button
                        size="lg"
                        type="submit"
                        disabled={availableCount === 0}
                        className="!h-[50px] w-full gap-2 !rounded-[14px] bg-[#6426ee] !px-5 font-extrabold hover:bg-[#5520d5] sm:w-auto sm:min-w-[238px]"
                    >
                        <Play
                            aria-hidden="true"
                            className="size-[18px] fill-current"
                        />
                        Bắt đầu luyện tập
                    </Button>
                </footer>
            </form>
        </div>
    );
}

function RandomTechnologyPicker({
    group,
    selection,
    onChange,
}: {
    group: string;
    selection: QuestionFilterOption[];
    onChange: (selection: QuestionFilterOption[]) => void;
}) {
    const [search, setSearch] = useState('');
    const options = useQuestionFilterOptions(group);
    const normalize = (text: string) =>
        text
            .normalize('NFD')
            .replace(/\p{Diacritic}/gu, '')
            .toLowerCase()
            .replace(/đ/g, 'd');
    const query = normalize(search.trim());
    const technologies = options.data?.technologies ?? [];
    const filtered = technologies.filter(({ label }) =>
        normalize(label).includes(query),
    );
    const label =
        selection.length > 1
            ? `${selection.length} công nghệ đã chọn`
            : (selection[0]?.label ?? 'Tất cả công nghệ');

    return (
        <Popover.Root onOpenChange={(open) => !open && setSearch('')}>
            <Popover.Trigger asChild>
                <button
                    type="button"
                    aria-label={`Công nghệ: ${label}`}
                    disabled={options.isSuccess && !technologies.length}
                    className={technologyField}
                >
                    <span className="truncate">{label}</span>
                    <ChevronDown
                        aria-hidden="true"
                        className="text-muted-foreground size-4 shrink-0 transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none"
                    />
                </button>
            </Popover.Trigger>
            <Popover.Portal>
                <Popover.Content
                    aria-label="Chọn công nghệ"
                    align="start"
                    sideOffset={6}
                    collisionPadding={12}
                    className="border-primary/15 bg-card z-[70] flex max-h-[min(20rem,var(--radix-popover-content-available-height))] w-[var(--radix-popover-trigger-width)] min-w-0 flex-col overflow-hidden rounded-xl border shadow-[0_10px_26px_-10px_#2811484d] outline-none"
                >
                    <div className="border-primary/10 shrink-0 border-b p-2.5">
                        <label className="border-primary/16 focus-within:border-primary flex h-9 min-w-0 items-center gap-2 rounded-lg border px-2.5">
                            <Search
                                aria-hidden="true"
                                className="text-muted-foreground size-4 shrink-0"
                            />
                            <input
                                type="search"
                                aria-label="Tìm công nghệ"
                                placeholder="Tìm công nghệ…"
                                value={search}
                                onChange={(event) =>
                                    setSearch(event.target.value)
                                }
                                className="text-foreground w-full min-w-0 bg-transparent text-sm outline-none"
                            />
                        </label>
                    </div>
                    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
                        {options.isPending ? (
                            <p
                                role="status"
                                className="text-muted-foreground px-1 py-2 text-sm"
                            >
                                Đang tải công nghệ…
                            </p>
                        ) : options.isError ? (
                            <div
                                role="alert"
                                className="text-muted-foreground flex flex-wrap items-center gap-2 px-1 py-2 text-sm"
                            >
                                Không thể tải công nghệ.
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => void options.refetch()}
                                >
                                    Thử lại
                                </Button>
                            </div>
                        ) : filtered.length ? (
                            <fieldset className="min-w-0 space-y-0.5">
                                <legend className="sr-only">
                                    Công nghệ trong chủ đề
                                </legend>
                                {filtered.map((item) => (
                                    <label
                                        key={item.value}
                                        className="hover:bg-primary/6 has-checked:bg-primary/10 has-checked:text-primary has-focus-visible:ring-primary/35 flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm font-semibold has-focus-visible:ring-2 has-focus-visible:ring-inset"
                                    >
                                        <input
                                            type="checkbox"
                                            checked={selection.some(
                                                ({ value }) =>
                                                    value === item.value,
                                            )}
                                            onChange={(event) =>
                                                onChange(
                                                    event.target.checked
                                                        ? [...selection, item]
                                                        : selection.filter(
                                                              ({ value }) =>
                                                                  value !==
                                                                  item.value,
                                                          ),
                                                )
                                            }
                                            className="accent-primary size-4 shrink-0"
                                        />
                                        <span className="min-w-0 [overflow-wrap:anywhere]">
                                            {item.label}
                                        </span>
                                    </label>
                                ))}
                            </fieldset>
                        ) : (
                            <p className="text-muted-foreground px-1 py-2 text-sm">
                                Không tìm thấy công nghệ phù hợp.
                            </p>
                        )}
                    </div>
                    <div className="border-primary/10 flex shrink-0 items-center justify-between gap-1 border-t p-2">
                        <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={!selection.length}
                            onClick={() => onChange([])}
                        >
                            <Trash2 aria-hidden="true" className="size-3.5" />
                            Bỏ lọc
                        </Button>
                        <Popover.Close asChild>
                            <Button
                                type="button"
                                size="sm"
                                className="!rounded-lg font-semibold"
                            >
                                <Check aria-hidden="true" className="size-4" />
                                Hoàn tất
                            </Button>
                        </Popover.Close>
                    </div>
                </Popover.Content>
            </Popover.Portal>
        </Popover.Root>
    );
}
