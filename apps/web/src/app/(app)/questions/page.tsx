import { QuestionBankPage } from '@/components/question-bank/question-bank-page';

export default async function QuestionsPage({
    searchParams,
}: {
    searchParams: Promise<{ question?: string | string[]; view?: string }>;
}) {
    const { question, view } = await searchParams;
    const initialQuestionId =
        typeof question === 'string' &&
        /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(question)
            ? question
            : null;

    const initialView =
        view === 'topics' || view === 'bookmarks' ? view : undefined;
    return (
        <QuestionBankPage
            key={initialView ?? 'catalog'}
            initialQuestionId={initialQuestionId}
            initialView={initialView}
        />
    );
}
