import { SkillProgressPage } from '@/components/skill-progress/skill-progress-page';
import { skillPeriod } from '@/services/skill-progress.service';

export default async function Page({
    searchParams,
}: {
    searchParams: Promise<{ days?: string; view?: string }>;
}) {
    const { days, view } = await searchParams;
    return (
        <SkillProgressPage
            days={skillPeriod(days)}
            view={view === 'progress' || view === 'gap' ? view : 'skills'}
        />
    );
}
