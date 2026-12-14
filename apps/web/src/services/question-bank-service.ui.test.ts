import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api-error';
import {
    bookmarkQuestion,
    getQuestion,
    getQuestions,
    removeQuestionBookmark,
} from './question-bank.service';

const api = vi.hoisted(() => ({
    getData: vi.fn(),
    postData: vi.fn(),
    deleteData: vi.fn(),
}));

vi.mock('@/lib/api-client', () => api);

describe('Question Bank service', () => {
    beforeEach(() => vi.clearAllMocks());

    it('serializes supported list filters and unwraps pagination', async () => {
        const page = {
            items: [],
            pagination: { page: 2, limit: 12, total: 0, totalPages: 0 },
        };
        api.getData.mockResolvedValue({ success: true, data: page });

        await expect(
            getQuestions({
                page: 2,
                limit: 12,
                search: 'React hooks',
                category: 'TECHNICAL',
                bookmarked: true,
                sort: 'TOPIC_ASC',
            }),
        ).resolves.toEqual(page);

        expect(api.getData).toHaveBeenCalledWith(
            '/questions/bookmarks?page=2&limit=12&search=React+hooks&category=TECHNICAL&sort=TOPIC_ASC',
        );
    });

    it('uses canonical detail and bookmark paths', async () => {
        const detail = {
            id: 'q1',
            referenceAnswer: 'Một đáp án tham khảo.',
        };
        api.getData.mockResolvedValue({ success: true, data: detail });
        api.postData.mockResolvedValue({
            success: true,
            data: { questionId: 'q1' },
        });
        api.deleteData.mockResolvedValue({
            success: true,
            data: { questionId: 'q1', bookmarked: false },
        });

        await expect(getQuestion('q1')).resolves.toBe(detail);
        await bookmarkQuestion('q1');
        await removeQuestionBookmark('q1');

        expect(api.getData).toHaveBeenCalledWith('/questions/q1');
        expect(api.postData).toHaveBeenCalledWith('/questions/q1/bookmark');
        expect(api.deleteData).toHaveBeenCalledWith('/questions/q1/bookmark');
    });

    it('normalizes transport failures', async () => {
        api.getData.mockRejectedValue(new Error('offline'));
        await expect(
            getQuestions({ page: 1, limit: 12 }),
        ).rejects.toBeInstanceOf(ApiError);
    });
});
