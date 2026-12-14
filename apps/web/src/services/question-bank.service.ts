import { deleteData, getData, postData } from '@/lib/api-client';
import { normalizeApiError } from '@/lib/api-error';
import type { ApiSuccessResponse } from '@/types/api';
import type {
    PublicQuestion,
    PublicQuestionDetail,
    QuestionBankSummary,
    QuestionFilterOptions,
    QuestionBookmark,
    QuestionListParams,
    QuestionPage,
    RemovedQuestionBookmark,
} from '@/types/question-bank';

function buildQuestionQuery(params: QuestionListParams): string {
    const query = new URLSearchParams();

    Object.entries(params).forEach(([key, value]) => {
        if (Array.isArray(value)) {
            value.forEach((item) => query.append(key, item));
        } else if (value !== undefined && value !== '') {
            query.set(key, String(value));
        }
    });

    return query.toString();
}

export async function getQuestions(
    params: QuestionListParams,
): Promise<QuestionPage> {
    try {
        if (params.bookmarked === true) {
            const filters = { ...params, bookmarked: undefined };
            const { data } = await getData<
                ApiSuccessResponse<{
                    items: {
                        question: PublicQuestion;
                        practice?: PublicQuestion['practice'];
                    }[];
                    pagination: QuestionPage['pagination'];
                }>
            >(`/questions/bookmarks?${buildQuestionQuery(filters)}`);
            return {
                pagination: data.pagination,
                items: data.items.map(({ question, practice }) => ({
                    ...question,
                    practice,
                })),
            };
        }
        const response = await getData<ApiSuccessResponse<QuestionPage>>(
            `/questions?${buildQuestionQuery(params)}`,
        );
        return response.data;
    } catch (error) {
        throw normalizeApiError(error);
    }
}

export async function getQuestion(id: string): Promise<PublicQuestionDetail> {
    try {
        const response = await getData<
            ApiSuccessResponse<PublicQuestionDetail>
        >(`/questions/${id}`);
        return response.data;
    } catch (error) {
        throw normalizeApiError(error);
    }
}

export async function getQuestionBankSummary(): Promise<QuestionBankSummary> {
    try {
        const response =
            await getData<ApiSuccessResponse<QuestionBankSummary>>(
                '/questions/summary',
            );
        return response.data;
    } catch (error) {
        throw normalizeApiError(error);
    }
}

export async function getQuestionFilterOptions(
    topicGroup?: string,
): Promise<QuestionFilterOptions> {
    try {
        const response = await getData<
            ApiSuccessResponse<QuestionFilterOptions>
        >(
            topicGroup
                ? `/questions/filter-options?${new URLSearchParams({ topicGroup })}`
                : '/questions/filter-options',
        );
        return response.data;
    } catch (error) {
        throw normalizeApiError(error);
    }
}

export async function getRandomQuestion(): Promise<PublicQuestionDetail> {
    try {
        const response =
            await getData<ApiSuccessResponse<PublicQuestionDetail>>(
                '/questions/random',
            );
        return response.data;
    } catch (error) {
        throw normalizeApiError(error);
    }
}

export async function bookmarkQuestion(id: string): Promise<QuestionBookmark> {
    try {
        const response = await postData<ApiSuccessResponse<QuestionBookmark>>(
            `/questions/${id}/bookmark`,
        );
        return response.data;
    } catch (error) {
        throw normalizeApiError(error);
    }
}

export async function removeQuestionBookmark(
    id: string,
): Promise<RemovedQuestionBookmark> {
    try {
        const response = await deleteData<
            ApiSuccessResponse<RemovedQuestionBookmark>
        >(`/questions/${id}/bookmark`);
        return response.data;
    } catch (error) {
        throw normalizeApiError(error);
    }
}
