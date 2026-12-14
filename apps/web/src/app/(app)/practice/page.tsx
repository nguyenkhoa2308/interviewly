import { PracticeWorkspace } from '@/components/practice/practice-workspace';
import { PracticeOverview } from '@/components/practice/practice-overview';

const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

export default async function PracticePage({
    searchParams,
}: {
    searchParams: Promise<{
        question?: string;
        attempt?: string;
        view?: string;
    }>;
}) {
    const { question, attempt, view } = await searchParams;
    const questionId =
        typeof question === 'string' && uuid.test(question)
            ? question
            : undefined;
    const attemptId =
        typeof attempt === 'string' && uuid.test(attempt) ? attempt : undefined;
    if (view === 'round' && !attemptId && !questionId) {
        return <PracticeWorkspace key="round" round />;
    }
    if (view === 'random' && !attemptId && !questionId) {
        return <PracticeWorkspace key="random" setup />;
    }
    if ((view === 'topics' || view === 'saved') && !attemptId && !questionId) {
        return <PracticeWorkspace key={view} source={view} />;
    }
    if (!attemptId && !questionId && view !== 'history') {
        return <PracticeOverview />;
    }

    return (
        <PracticeWorkspace
            key={attemptId ?? questionId ?? 'history'}
            questionId={questionId}
            attemptId={attemptId}
        />
    );
}
