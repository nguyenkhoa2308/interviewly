import { deleteData, getData, postData } from '@/lib/api-client';
import { normalizeApiError } from '@/lib/api-error';
import type { ApiSuccessResponse } from '@/types/api';
import type {
    QuestionCategory,
    QuestionDifficulty,
    QuestionListSort,
} from '@/types/question-bank';

type QuestionSummary = {
    content: string;
    topic: string;
    category: QuestionCategory;
    difficulty: QuestionDifficulty;
};
export type PracticeRoundQuestion = Pick<
    QuestionSummary,
    'content' | 'topic'
> & {
    id: string;
};
export type PracticeRoundParams = {
    mode?: 'topic';
    search?: string;
    sort?: QuestionListSort;
    topic?: string;
    topics?: string[];
    topicGroup?: string;
    technologies?: string[];
    difficulty?: QuestionDifficulty;
    saved?: boolean;
    practiced?: boolean;
    size?: 1 | 3 | 5 | 10;
    firstQuestionId?: string;
};
export type PracticeTopicGroup = { key: string; label: string; count: number };
export type PracticeQuestion = QuestionSummary & {
    context: string | null;
    contentVersion: number;
    rubricVersion: number;
};
export type PracticeSubmission = {
    attemptId: string;
    questionId: string;
    answer: string;
    contentVersion: number;
    rubricVersion: number;
};
export interface PracticeSummary {
    id: string;
    questionId: string;
    status: 'DRAFT' | 'EVALUATING' | 'COMPLETED' | 'FAILED';
    score: number | null;
    question: QuestionSummary | null;
    createdAt: string;
    completedAt: string | null;
}
export interface PracticeDetail extends PracticeSummary {
    practiceCount: number;
    answer: string | null;
    context: string | null;
    referenceAnswer: string | null;
    canRetry: boolean;
    feedback: {
        summary: string;
        strengths: string[];
        improvements: { area: string; suggestion: string }[];
    } | null;
}

export const practiceStatsDays = [7, 30, 90] as const;
export type PracticeStatsDays = (typeof practiceStatsDays)[number];
type PracticePeriodStats = {
    attempts: number;
    averageScore: number | null;
    questions: number;
};
export interface PracticeStats {
    current: PracticePeriodStats;
    previous: PracticePeriodStats;
    daily: { date: string; averageScore: number | null }[];
}

async function request<T>(action: () => Promise<ApiSuccessResponse<T>>) {
    try {
        return (await action()).data;
    } catch (error) {
        throw normalizeApiError(error);
    }
}

export const getPracticeQuestion = (id: string) =>
    request(() =>
        getData<ApiSuccessResponse<PracticeQuestion>>(
            `/practice/questions/${id}`,
        ),
    );
export const getPracticeRound = (params?: PracticeRoundParams) => {
    const query = new URLSearchParams();
    if (params?.mode) query.set('mode', params.mode);
    if (params?.sort) query.set('sort', params.sort);
    if (params?.search) query.set('search', params.search);
    if (params?.topic) query.set('topic', params.topic);
    for (const topic of params?.topics ?? []) query.append('topics', topic);
    if (params?.topicGroup) query.set('topicGroup', params.topicGroup);
    for (const technology of params?.technologies ?? [])
        query.append('technologies', technology);
    if (params?.difficulty) query.set('difficulty', params.difficulty);
    if (params?.saved) query.set('saved', 'true');
    if (params?.practiced !== undefined)
        query.set('practiced', String(params.practiced));
    if (params?.size) query.set('size', String(params.size));
    if (params?.firstQuestionId)
        query.set('firstQuestionId', params.firstQuestionId);
    return request(() =>
        getData<ApiSuccessResponse<{ items: PracticeRoundQuestion[] }>>(
            query.size ? `/practice/round?${query}` : '/practice/round',
        ),
    );
};
export const getPracticeTopicGroups = () =>
    request(() =>
        getData<ApiSuccessResponse<PracticeTopicGroup[]>>(
            '/practice/topic-groups',
        ),
    );
export const getPracticeAttempt = (id: string) =>
    request(() =>
        getData<ApiSuccessResponse<PracticeDetail>>(`/practice/attempts/${id}`),
    );
export const getPracticeStats = (days: PracticeStatsDays) =>
    request(() =>
        getData<ApiSuccessResponse<PracticeStats>>(
            `/practice/stats?days=${days}`,
        ),
    );
export const getPracticeSavedSummary = () =>
    request(() =>
        getData<
            ApiSuccessResponse<{
                saved: number;
                practiced: number;
                averageScore: number | null;
            }>
        >('/practice/saved-summary'),
    );

export type PracticeHistoryFilters = {
    days?: PracticeStatsDays;
    status?: PracticeSummary['status'];
    search?: string;
};

export type PracticeDeletion =
    { scope: 'selected'; ids: string[] } | { scope: 'all' };

export const deletePracticeAttempts = (input: PracticeDeletion) =>
    request(() =>
        deleteData<ApiSuccessResponse<{ deleted: number }>>(
            '/practice/attempts',
            { data: input },
        ),
    );

export const listPracticeAttempts = (
    page: number,
    filters?: PracticeHistoryFilters,
) => {
    const query = new URLSearchParams({ page: String(page) });
    if (filters?.days) query.set('days', String(filters.days));
    if (filters?.status) query.set('status', filters.status);
    const search = filters?.search?.trim();
    if (search) query.set('search', search);
    return request(() =>
        getData<
            ApiSuccessResponse<{
                items: PracticeSummary[];
                pagination: {
                    page: number;
                    limit: number;
                    total: number;
                    totalPages: number;
                };
            }>
        >(`/practice/attempts?${query}`),
    );
};
export const submitPractice = (input: PracticeSubmission) =>
    request(() =>
        postData<ApiSuccessResponse<PracticeDetail>>(
            '/practice/attempts',
            input,
            { timeout: 45_000 },
        ),
    );
export const retryPractice = (id: string) =>
    request(() =>
        postData<ApiSuccessResponse<PracticeDetail>>(
            `/practice/attempts/${id}/retry`,
            undefined,
            { timeout: 45_000 },
        ),
    );
