import Image from 'next/image';
import type { LucideIcon } from 'lucide-react';

export const practiceSurface =
    'min-w-0 rounded-2xl bg-card/90 shadow-[0_1px_3px_#6a3eab14,0_7px_20px_-12px_#613cb355]';

export function PracticePageHeading({
    icon: Icon,
    title,
    description,
}: {
    icon: LucideIcon;
    title: string;
    description: string;
}) {
    return (
        <header className="flex items-start gap-3.5 sm:items-center">
            <span className="bg-primary/10 text-primary grid size-11 shrink-0 place-items-center rounded-xl sm:size-[52px]">
                <Icon
                    aria-hidden="true"
                    className="size-6 sm:size-7"
                    strokeWidth={1.9}
                />
            </span>
            <div className="min-w-0">
                <h1 className="text-[25px] leading-tight font-extrabold tracking-tight sm:text-[32px]">
                    {title}
                </h1>
                <p className="text-muted-foreground mt-1 text-sm">
                    {description}
                </p>
            </div>
        </header>
    );
}

export function PracticeMetrics({
    items,
    image,
}: {
    items: {
        label: string;
        value: string | number;
        icon: LucideIcon;
        color?: string;
        iconBackground?: string;
    }[];
    image?: { src: string; width: number; height: number };
}) {
    return (
        <section
            aria-label="Thống kê luyện tập"
            className="@container relative isolate"
        >
            <dl
                className={
                    image
                        ? 'grid grid-cols-2 gap-2.5 @min-[650px]:grid-cols-4 @min-[980px]:pr-52'
                        : 'grid grid-cols-2 gap-3 sm:gap-4 @min-[650px]:grid-cols-4'
                }
            >
                {items.map(
                    ({ label, value, icon: Icon, color, iconBackground }) => (
                        <div
                            key={label}
                            className={`${practiceSurface} flex min-h-[82px] flex-wrap items-start gap-2.5 px-3 py-3.5 sm:flex-nowrap sm:items-center sm:px-4`}
                        >
                            <span
                                className={
                                    iconBackground
                                        ? `grid size-10 shrink-0 place-items-center rounded-xl sm:size-12 ${iconBackground}`
                                        : 'shrink-0'
                                }
                            >
                                <Icon
                                    aria-hidden="true"
                                    className={`${iconBackground ? 'size-6' : 'size-5'} ${color ?? 'text-primary'}`}
                                    strokeWidth={2}
                                />
                            </span>
                            <div className="flex min-w-0 flex-col">
                                <dt className="text-muted-foreground order-2 mt-1.5 text-xs leading-snug font-medium">
                                    {label}
                                </dt>
                                <dd className="order-1 text-xl leading-none font-extrabold tabular-nums sm:text-2xl">
                                    {value}
                                </dd>
                            </div>
                        </div>
                    ),
                )}
            </dl>
            {image && (
                <Image
                    {...image}
                    alt=""
                    sizes="208px"
                    className="pointer-events-none absolute right-0 bottom-0 hidden h-auto w-49 select-none @min-[980px]:block"
                />
            )}
        </section>
    );
}
