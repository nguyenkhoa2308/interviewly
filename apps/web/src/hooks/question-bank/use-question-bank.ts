'use client';

import {
    useMutation,
    useMutationState,
    useQuery,
    useQueryClient,
} from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import {
    bookmarkQuestion,
    getQuestion,
    getQuestionBankSummary,
    getQuestionFilterOptions,
    getQuestions,
    getRandomQuestion,
    removeQuestionBookmark,
} from '@/services/question-bank.service';
import type {
    PublicQuestion,
    PublicQuestionDetail,
    QuestionListParams,
    QuestionPage,
} from '@/types/question-bank';
import { questionBankKeys } from './question-bank-keys';

export function useQuestions(params: QuestionListParams) {
    return useQuery({
        queryKey: questionBankKeys.list(params),
        queryFn: () => getQuestions(params),
        placeholderData: (previous) => previous,
        meta: { requiresAuth: true },
    });
}

export function useQuestion(id: string, enabled = true) {
    return useQuery({
        queryKey: questionBankKeys.detail(id),
        queryFn: () => getQuestion(id),
        enabled: enabled && Boolean(id),
        meta: { requiresAuth: true },
    });
}

export function useQuestionBankSummary() {
    return useQuery({
        queryKey: questionBankKeys.summary(),
        queryFn: getQuestionBankSummary,
        meta: { requiresAuth: true },
    });
}

export function useQuestionFilterOptions(topicGroup?: string) {
    return useQuery({
        queryKey: questionBankKeys.filterOptions(topicGroup),
        queryFn: () => getQuestionFilterOptions(topicGroup),
        staleTime: 5 * 60 * 1000,
        meta: { requiresAuth: true },
    });
}

export function useRandomQuestion() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationKey: questionBankKeys.random(),
        mutationFn: getRandomQuestion,
        onSuccess: (question) => {
            queryClient.setQueryData(
                questionBankKeys.detail(question.id),
                question,
            );
        },
    });
}

function updateBookmarkState<Question extends PublicQuestion>(
    question: Question | undefined,
    questionId: string,
    isBookmarked: boolean,
): Question | undefined {
    return question?.id === questionId
        ? ({ ...question, isBookmarked } as Question)
        : question;
}

export function useQuestionBookmarkMutation() {
    const queryClient = useQueryClient();

    const mutation = useMutation({
        mutationKey: questionBankKeys.bookmarkMutations(),
        mutationFn: async ({
            questionId,
            isBookmarked,
        }: {
            questionId: string;
            isBookmarked: boolean;
        }) => {
            if (isBookmarked) {
                await removeQuestionBookmark(questionId);
            } else {
                await bookmarkQuestion(questionId);
            }
            return { questionId, isBookmarked: !isBookmarked };
        },
        onSuccess: ({ questionId, isBookmarked }) => {
            queryClient.setQueriesData<QuestionPage>(
                { queryKey: questionBankKeys.lists() },
                (page) =>
                    page
                        ? {
                              ...page,
                              items: page.items.map((question) =>
                                  updateBookmarkState(
                                      question,
                                      questionId,
                                      isBookmarked,
                                  )!,
                              ),
                          }
                        : page,
            );
            queryClient.setQueryData<PublicQuestionDetail>(
                questionBankKeys.detail(questionId),
                (question) =>
                    updateBookmarkState(question, questionId, isBookmarked),
            );
            void queryClient.invalidateQueries({
                queryKey: questionBankKeys.bookmarks(),
            });
            void queryClient.invalidateQueries({
                queryKey: questionBankKeys.summary(),
            });
            void queryClient.invalidateQueries({
                queryKey: questionBankKeys.lists(),
                predicate: ({ queryKey }) =>
                    (queryKey[2] as QuestionListParams | undefined)
                        ?.bookmarked !== undefined,
            });
            void queryClient.invalidateQueries({
                queryKey: ['practice', 'saved-summary'],
            });
            void queryClient.invalidateQueries({
                queryKey: ['practice', 'round'],
                refetchType: 'none',
            });
        },
    });

    const pendingQuestionIdsList = useMutationState({
        filters: {
            mutationKey: questionBankKeys.bookmarkMutations(),
            status: 'pending',
        },
        select: (pendingMutation) =>
            (
                pendingMutation.state.variables as
                    { questionId: string; isBookmarked: boolean } | undefined
            )?.questionId,
    });
    const pendingQuestionIds = useMemo(
        () =>
            new Set(
                pendingQuestionIdsList.filter(
                    (questionId): questionId is string => Boolean(questionId),
                ),
            ),
        [pendingQuestionIdsList],
    );

    const mutate = mutation.mutate;
    const guardedMutate = useCallback(
        (
            variables: Parameters<typeof mutate>[0],
            options?: Parameters<typeof mutate>[1],
        ) => {
            const alreadyPending = queryClient
                .getMutationCache()
                .findAll({
                    mutationKey: questionBankKeys.bookmarkMutations(),
                    status: 'pending',
                })
                .some(
                    (pendingMutation) =>
                        (
                            pendingMutation.state.variables as
                                { questionId: string } | undefined
                        )?.questionId === variables.questionId,
                );

            if (!alreadyPending) {
                mutate(variables, options);
            }
        },
        [mutate, queryClient],
    );

    return {
        ...mutation,
        mutate: guardedMutate,
        pendingQuestionIds,
    };
}
