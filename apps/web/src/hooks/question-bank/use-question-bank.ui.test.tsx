import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type {
    PublicQuestion,
    PublicQuestionDetail,
    QuestionPage,
} from '@/types/question-bank';
import { questionBankKeys } from './question-bank-keys';
import { useQuestionBookmarkMutation } from './use-question-bank';

const service = vi.hoisted(() => ({
    bookmarkQuestion: vi.fn(),
    removeQuestionBookmark: vi.fn(),
    getQuestion: vi.fn(),
    getQuestions: vi.fn(),
}));

vi.mock('@/services/question-bank.service', () => service);

const question: PublicQuestion = {
    id: 'q1',
    content: 'React render như thế nào?',
    context: null,
    category: 'TECHNICAL',
    topic: 'React',
    difficulty: 'MEDIUM',
    targetRole: 'Frontend Developer',
    experienceLevel: 'JUNIOR',
    createdAt: '2026-11-14T00:00:00.000Z',
    updatedAt: '2026-11-14T00:00:00.000Z',
    isBookmarked: false,
};
const questionDetail: PublicQuestionDetail = {
    ...question,
    referenceAnswer:
        'Event loop điều phối call stack, microtask queue và task queue.',
};

function createDeferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (reason?: unknown) => void;
    const promise = new Promise<T>((resolvePromise, rejectPromise) => {
        resolve = resolvePromise;
        reject = rejectPromise;
    });
    return { promise, resolve, reject };
}

function createWrapper(client: QueryClient) {
    return function QueryWrapper({ children }: PropsWithChildren) {
        return (
            <QueryClientProvider client={client}>
                {children}
            </QueryClientProvider>
        );
    };
}

describe('useQuestionBookmarkMutation', () => {
    beforeEach(() => vi.clearAllMocks());

    it('keeps list and detail bookmark caches synchronized', async () => {
        const client = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        });
        const params = { page: 1, limit: 12 };
        const page: QuestionPage = {
            items: [question],
            pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
        };
        client.setQueryData(questionBankKeys.list(params), page);
        client.setQueryData(questionBankKeys.detail('q1'), questionDetail);
        service.bookmarkQuestion.mockResolvedValue({ questionId: 'q1' });

        const wrapper = createWrapper(client);
        const { result } = renderHook(() => useQuestionBookmarkMutation(), {
            wrapper,
        });

        result.current.mutate({ questionId: 'q1', isBookmarked: false });
        await waitFor(() => expect(result.current.isSuccess).toBe(true));

        expect(
            client.getQueryData<QuestionPage>(questionBankKeys.list(params))
                ?.items[0].isBookmarked,
        ).toBe(true);
        expect(
            client.getQueryData<PublicQuestionDetail>(
                questionBankKeys.detail('q1'),
            )?.isBookmarked,
        ).toBe(true);
        expect(
            client.getQueryData<PublicQuestionDetail>(
                questionBankKeys.detail('q1'),
            )?.referenceAnswer,
        ).toBe(questionDetail.referenceAnswer);
    });

    it('does not mutate cache when the bookmark request fails', async () => {
        const client = new QueryClient({
            defaultOptions: { mutations: { retry: false } },
        });
        client.setQueryData(questionBankKeys.detail('q1'), questionDetail);
        service.bookmarkQuestion.mockRejectedValue(new Error('failed'));
        const wrapper = createWrapper(client);
        const { result } = renderHook(() => useQuestionBookmarkMutation(), {
            wrapper,
        });

        result.current.mutate({ questionId: 'q1', isBookmarked: false });
        await waitFor(() => expect(result.current.isError).toBe(true));

        expect(
            client.getQueryData<PublicQuestionDetail>(
                questionBankKeys.detail('q1'),
            )?.isBookmarked,
        ).toBe(false);
    });

    it('removes a bookmark and synchronizes cached list and detail data', async () => {
        const client = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        });
        const bookmarkedQuestion = { ...question, isBookmarked: true };
        const params = { page: 2, limit: 12, search: 'React' };
        client.setQueryData<QuestionPage>(questionBankKeys.list(params), {
            items: [bookmarkedQuestion],
            pagination: { page: 2, limit: 12, total: 13, totalPages: 2 },
        });
        client.setQueryData(questionBankKeys.detail('q1'), {
            ...bookmarkedQuestion,
            referenceAnswer: 'Đáp án vẫn được giữ.',
        });
        service.removeQuestionBookmark.mockResolvedValue({ questionId: 'q1' });
        const { result } = renderHook(() => useQuestionBookmarkMutation(), {
            wrapper: createWrapper(client),
        });

        act(() => {
            result.current.mutate({
                questionId: 'q1',
                isBookmarked: true,
            });
        });
        await waitFor(() => expect(result.current.isSuccess).toBe(true));

        expect(service.removeQuestionBookmark).toHaveBeenCalledWith('q1');
        expect(
            client.getQueryData<QuestionPage>(questionBankKeys.list(params))
                ?.items[0].isBookmarked,
        ).toBe(false);
        expect(
            client.getQueryData<PublicQuestionDetail>(
                questionBankKeys.detail('q1'),
            )?.isBookmarked,
        ).toBe(false);
        expect(
            client.getQueryData<PublicQuestionDetail>(
                questionBankKeys.detail('q1'),
            )?.referenceAnswer,
        ).toBe('Đáp án vẫn được giữ.');
    });

    it('invalidates the saved-list cache after a successful change', async () => {
        const client = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        });
        client.setQueryData(questionBankKeys.bookmarks(), {
            items: [question],
        });
        const savedList = questionBankKeys.list({
            page: 1,
            limit: 8,
            bookmarked: true,
        });
        const savedSummary = ['practice', 'saved-summary'];
        const savedRound = ['practice', 'round', { saved: true }];
        client.setQueryData(savedList, { items: [question] });
        client.setQueryData(savedSummary, { saved: 0 });
        client.setQueryData(savedRound, { items: [] });
        service.bookmarkQuestion.mockResolvedValue({ questionId: 'q1' });
        const { result } = renderHook(() => useQuestionBookmarkMutation(), {
            wrapper: createWrapper(client),
        });

        act(() => {
            result.current.mutate({
                questionId: 'q1',
                isBookmarked: false,
            });
        });
        await waitFor(() => expect(result.current.isSuccess).toBe(true));

        expect(
            client.getQueryState(questionBankKeys.bookmarks())?.isInvalidated,
        ).toBe(true);
        expect(client.getQueryState(savedList)?.isInvalidated).toBe(true);
        expect(client.getQueryState(savedSummary)?.isInvalidated).toBe(true);
        expect(client.getQueryState(savedRound)?.isInvalidated).toBe(true);
    });

    it('prevents duplicate requests for the same question while pending', async () => {
        const client = new QueryClient();
        const deferred = createDeferred<{ questionId: string }>();
        service.bookmarkQuestion.mockReturnValue(deferred.promise);
        const { result } = renderHook(() => useQuestionBookmarkMutation(), {
            wrapper: createWrapper(client),
        });

        act(() => {
            result.current.mutate({
                questionId: 'q1',
                isBookmarked: false,
            });
            result.current.mutate({
                questionId: 'q1',
                isBookmarked: false,
            });
        });

        await waitFor(() =>
            expect(service.bookmarkQuestion).toHaveBeenCalledTimes(1),
        );
        await waitFor(() =>
            expect(result.current.pendingQuestionIds.has('q1')).toBe(true),
        );

        await act(async () => {
            deferred.resolve({ questionId: 'q1' });
            await deferred.promise;
        });
        await waitFor(() =>
            expect(result.current.pendingQuestionIds.has('q1')).toBe(false),
        );
    });

    it('tracks concurrent requests independently per question', async () => {
        const client = new QueryClient();
        const first = createDeferred<{ questionId: string }>();
        const second = createDeferred<{ questionId: string }>();
        service.bookmarkQuestion.mockImplementation((questionId: string) =>
            questionId === 'q1' ? first.promise : second.promise,
        );
        const { result } = renderHook(() => useQuestionBookmarkMutation(), {
            wrapper: createWrapper(client),
        });

        act(() => {
            result.current.mutate({
                questionId: 'q1',
                isBookmarked: false,
            });
            result.current.mutate({
                questionId: 'q2',
                isBookmarked: false,
            });
        });

        await waitFor(() =>
            expect(service.bookmarkQuestion).toHaveBeenCalledTimes(2),
        );
        await waitFor(() => {
            expect(result.current.pendingQuestionIds).toEqual(
                new Set(['q1', 'q2']),
            );
        });

        await act(async () => {
            first.resolve({ questionId: 'q1' });
            second.resolve({ questionId: 'q2' });
            await Promise.all([first.promise, second.promise]);
        });
        await waitFor(() =>
            expect(result.current.pendingQuestionIds.size).toBe(0),
        );
    });

    it('clears pending state after failure and allows retry', async () => {
        const client = new QueryClient({
            defaultOptions: { mutations: { retry: false } },
        });
        service.bookmarkQuestion
            .mockRejectedValueOnce(new Error('failed'))
            .mockResolvedValueOnce({ questionId: 'q1' });
        const { result } = renderHook(() => useQuestionBookmarkMutation(), {
            wrapper: createWrapper(client),
        });

        act(() => {
            result.current.mutate({
                questionId: 'q1',
                isBookmarked: false,
            });
        });
        await waitFor(() => expect(result.current.isError).toBe(true));
        expect(result.current.pendingQuestionIds.has('q1')).toBe(false);

        act(() => {
            result.current.mutate({
                questionId: 'q1',
                isBookmarked: false,
            });
        });
        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect(service.bookmarkQuestion).toHaveBeenCalledTimes(2);
    });
});
