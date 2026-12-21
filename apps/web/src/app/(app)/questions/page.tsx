import { QuestionBankPage } from '@/components/question-bank/question-bank-page';

export default async function QuestionsPage({
    searchParams,
}: {
    searchParams: Promise<{
        q?: string | string[];
        question?: string | string[];
        view?: string;
    }>;
}) {
    const { question, view, q } = await searchParams;
    const initialSearch = typeof q === 'string' ? q.trim().slice(0, 100) : '';
    const initialQuestionId =
        typeof question === 'string' &&
        /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(question)
            ? question
            : null;

    const initialView =
        view === 'topics' || view === 'bookmarks' ? view : undefined;
    return (
        <QuestionBankPage
            key={(initialView ?? 'catalog') + ':' + initialSearch}
            initialSearch={initialSearch}
            initialQuestionId={initialQuestionId}
            initialView={initialView}
        />
    );
}
