import { notFound } from 'next/navigation';
import { SkillProgressPage } from '@/components/skill-progress/skill-progress-page';
import { skillPeriod } from '@/services/skill-progress.service';

export default async function Page({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ days?: string }>;
}) {
    const [{ id }, { days }] = await Promise.all([params, searchParams]);
    if (!/^(competency|topic|technology)-[a-f0-9]{24}$/.test(id)) notFound();
    return (
        <SkillProgressPage
            key={id}
            id={id}
            days={skillPeriod(days)}
            view="progress"
        />
    );
}
