'use client';

import { ChevronDown, CodeXml, Search } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useQuestionFilterOptions } from '@/hooks/question-bank';

export function PracticeTechnologyFilter({
    topicGroup,
    selected,
    onChange,
}: {
    topicGroup?: string;
    selected: string[];
    onChange: (values: string[]) => void;
}) {
    const [term, setTerm] = useState('');
    const [expanded, setExpanded] = useState(false);
    const options = useQuestionFilterOptions(topicGroup);
    if (options.isPending)
        return (
            <p role="status" className="text-muted-foreground text-sm">
                Đang tải công nghệ…
            </p>
        );
    if (options.isError)
        return (
            <div
                role="alert"
                className="flex flex-wrap items-center gap-2 text-sm"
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
        );
    const technologies = options.data.technologies ?? [];
    if (!technologies.length) return null;
    const search = term.trim().toLocaleLowerCase('vi');
    const matches = technologies.filter(({ label }) =>
        label.toLocaleLowerCase('vi').includes(search),
    );
    const visible = matches.filter(
        ({ value }, index) =>
            search || expanded || index < 7 || selected.includes(value),
    );
    const hiddenCount = matches.length - visible.length;

    return (
        <div
            role="group"
            aria-label="Công nghệ muốn luyện"
            className="min-w-0 space-y-2.5 py-3.5"
        >
            <h2 className="flex items-center gap-2 text-sm font-extrabold">
                <CodeXml aria-hidden="true" className="text-primary size-4" />{' '}
                Công nghệ
                <span
                    title={
                        selected.length
                            ? `${selected.length} công nghệ đã chọn`
                            : `${technologies.length} công nghệ có thể chọn`
                    }
                    className="bg-primary/8 ml-auto rounded-md px-2 py-0.5 tabular-nums"
                >
                    {selected.length || technologies.length}
                </span>
            </h2>
            <label className="border-primary/15 focus-within:border-primary/50 flex items-center gap-2 rounded-lg border px-2.5">
                <Search
                    aria-hidden="true"
                    className="text-muted-foreground size-4 shrink-0"
                />
                <input
                    aria-label="Tìm công nghệ"
                    placeholder="Tìm công nghệ…"
                    value={term}
                    onChange={(event) => setTerm(event.target.value)}
                    className="h-9 w-full min-w-0 text-sm outline-none"
                />
            </label>
            <div className="flex min-w-0 flex-wrap gap-1.5">
                {[{ value: '', label: 'Tất cả' }, ...visible].map(
                    ({ value, label }) => (
                        <button
                            key={value}
                            type="button"
                            aria-pressed={
                                value
                                    ? selected.includes(value)
                                    : !selected.length
                            }
                            onClick={() =>
                                onChange(
                                    !value
                                        ? []
                                        : selected.includes(value)
                                          ? selected.filter(
                                                (item) => item !== value,
                                            )
                                          : [...selected, value].sort(),
                                )
                            }
                            className="border-primary/16 bg-card/85 hover:bg-primary/8 aria-pressed:bg-primary/13 aria-pressed:text-primary focus-visible:outline-primary rounded-lg border px-2.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none"
                        >
                            {label}
                        </button>
                    ),
                )}
                {!search && (hiddenCount > 0 || expanded) && (
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        aria-expanded={expanded}
                        className="border-primary/20! rounded-lg! bg-transparent"
                        onClick={() => setExpanded(!expanded)}
                    >
                        {expanded ? 'Thu gọn' : `Xem thêm (${hiddenCount})`}
                        <ChevronDown
                            aria-hidden="true"
                            className={expanded ? 'rotate-180' : undefined}
                        />
                    </Button>
                )}
            </div>
            {search && !matches.length && (
                <p className="text-muted-foreground text-xs">
                    Không tìm thấy công nghệ phù hợp.
                </p>
            )}
        </div>
    );
}
