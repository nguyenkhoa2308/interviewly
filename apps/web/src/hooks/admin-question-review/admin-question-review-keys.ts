import type { AdminQuestionListParams } from '@/types/admin-question-review';

export const adminQuestionReviewKeys = {
    all: ['admin-question-review'] as const,
    lists: () => [...adminQuestionReviewKeys.all, 'list'] as const,
    list: (params: AdminQuestionListParams) =>
        [...adminQuestionReviewKeys.lists(), params] as const,
    details: () => [...adminQuestionReviewKeys.all, 'detail'] as const,
    detail: (id: string) => [...adminQuestionReviewKeys.details(), id] as const,
};
