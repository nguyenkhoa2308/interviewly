'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { questionBankKeys } from '@/hooks/question-bank/question-bank-keys';
import {
    getAdminQuestion,
    getAdminQuestions,
    publishAdminQuestion,
    reviewAdminQuestion,
} from '@/services/admin-question-review.service';
import type {
    AdminQuestionListParams,
    PublishQuestionCommand,
    ReviewQuestionCommand,
} from '@/types/admin-question-review';
import { adminQuestionReviewKeys } from './admin-question-review-keys';

export function useAdminQuestions(
    params: AdminQuestionListParams,
    enabled: boolean,
) {
    return useQuery({
        queryKey: adminQuestionReviewKeys.list(params),
        queryFn: () => getAdminQuestions(params),
        enabled,
        placeholderData: (previous) => previous,
        staleTime: 15_000,
        meta: { requiresAuth: true },
    });
}

export function useAdminQuestion(id: string, enabled: boolean) {
    return useQuery({
        queryKey: adminQuestionReviewKeys.detail(id),
        queryFn: () => getAdminQuestion(id),
        enabled: enabled && Boolean(id),
        staleTime: 10_000,
        meta: { requiresAuth: true },
    });
}

export function useReviewAdminQuestion() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({
            questionId,
            command,
        }: {
            questionId: string;
            command: ReviewQuestionCommand;
        }) => reviewAdminQuestion(questionId, command),
        retry: false,
        onSuccess: (_, { questionId }) => {
            void queryClient.invalidateQueries({
                queryKey: adminQuestionReviewKeys.lists(),
            });
            void queryClient.invalidateQueries({
                queryKey: adminQuestionReviewKeys.detail(questionId),
            });
        },
    });
}

export function usePublishAdminQuestion() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({
            questionId,
            command,
        }: {
            questionId: string;
            command: PublishQuestionCommand;
        }) => publishAdminQuestion(questionId, command),
        retry: false,
        onSuccess: (_, { questionId }) => {
            void queryClient.invalidateQueries({
                queryKey: adminQuestionReviewKeys.lists(),
            });
            void queryClient.invalidateQueries({
                queryKey: adminQuestionReviewKeys.detail(questionId),
            });
            void queryClient.invalidateQueries({
                queryKey: questionBankKeys.all,
            });
        },
    });
}
