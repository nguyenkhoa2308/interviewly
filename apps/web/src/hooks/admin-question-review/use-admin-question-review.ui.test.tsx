import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { questionBankKeys } from '@/hooks/question-bank/question-bank-keys';
import { adminQuestionReviewKeys } from './admin-question-review-keys';
import {
    useAdminQuestion,
    usePublishAdminQuestion,
    useReviewAdminQuestion,
} from './use-admin-question-review';

const service = vi.hoisted(() => ({
    getAdminQuestion: vi.fn(),
    getAdminQuestions: vi.fn(),
    reviewAdminQuestion: vi.fn(),
    publishAdminQuestion: vi.fn(),
}));
vi.mock('@/services/admin-question-review.service', () => service);

describe('admin question review hooks', () => {
    beforeEach(() => vi.clearAllMocks());

    it('does not fetch detail while disabled', () => {
        const { wrapper } = createClient();
        renderHook(() => useAdminQuestion('q1', false), { wrapper });
        expect(service.getAdminQuestion).not.toHaveBeenCalled();
    });

    it('invalidates list and detail after a review transition', async () => {
        service.reviewAdminQuestion.mockResolvedValue({ id: 'q1' });
        const { client, wrapper } = createClient();
        const invalidate = vi.spyOn(client, 'invalidateQueries');
        const { result } = renderHook(() => useReviewAdminQuestion(), {
            wrapper,
        });
        result.current.mutate({
            questionId: 'q1',
            command: {
                action: 'START_REVIEW',
                expectedContentVersion: 1,
                expectedRubricVersion: 1,
            },
        });
        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect(invalidate).toHaveBeenCalledWith({
            queryKey: adminQuestionReviewKeys.lists(),
        });
        expect(invalidate).toHaveBeenCalledWith({
            queryKey: adminQuestionReviewKeys.detail('q1'),
        });
    });

    it('also invalidates public Question Bank after publish', async () => {
        service.publishAdminQuestion.mockResolvedValue({ id: 'q1' });
        const { client, wrapper } = createClient();
        const invalidate = vi.spyOn(client, 'invalidateQueries');
        const { result } = renderHook(() => usePublishAdminQuestion(), {
            wrapper,
        });
        result.current.mutate({
            questionId: 'q1',
            command: {
                expectedContentVersion: 2,
                expectedRubricVersion: 3,
            },
        });
        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect(invalidate).toHaveBeenCalledWith({
            queryKey: questionBankKeys.all,
        });
    });
});

function createClient() {
    const client = new QueryClient({
        defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
        },
    });
    const wrapper = ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    return { client, wrapper };
}
