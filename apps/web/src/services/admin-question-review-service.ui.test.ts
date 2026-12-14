import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api-error';
import {
    getAdminQuestion,
    getAdminQuestions,
    publishAdminQuestion,
    reviewAdminQuestion,
    serializeAdminQuestionParams,
} from './admin-question-review.service';

const api = vi.hoisted(() => ({
    getData: vi.fn(),
    postData: vi.fn(),
}));

vi.mock('@/lib/api-client', () => api);

describe('Admin Question Review service', () => {
    beforeEach(() => vi.clearAllMocks());

    it('serializes exact backend filters and pagination', () => {
        expect(
            serializeAdminQuestionParams({
                page: 2,
                limit: 20,
                search: 'event loop',
                topic: 'javascript.runtime',
                category: 'TECHNICAL',
                difficulty: 'HARD',
                reviewStatus: 'IN_REVIEW',
                publicationStatus: 'DRAFT',
                sort: 'UPDATED_ASC',
            }),
        ).toBe(
            'page=2&limit=20&search=event+loop&topic=javascript.runtime&category=TECHNICAL&difficulty=HARD&reviewStatus=IN_REVIEW&publicationStatus=DRAFT&sort=UPDATED_ASC',
        );
    });

    it('unwraps list/detail responses from the API envelope', async () => {
        const page = {
            items: [],
            pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
        };
        api.getData
            .mockResolvedValueOnce({ success: true, data: page })
            .mockResolvedValueOnce({ success: true, data: { id: 'q1' } });

        await expect(getAdminQuestions({ page: 1, limit: 20 })).resolves.toBe(
            page,
        );
        await expect(getAdminQuestion('q1')).resolves.toEqual({ id: 'q1' });
        expect(api.getData).toHaveBeenNthCalledWith(
            1,
            '/admin/questions?page=1&limit=20',
        );
        expect(api.getData).toHaveBeenNthCalledWith(2, '/admin/questions/q1');
    });

    it('sends expected versions without actor identity', async () => {
        api.postData.mockResolvedValue({ success: true, data: { id: 'q1' } });
        const reviewCommand = {
            action: 'APPROVE' as const,
            expectedContentVersion: 3,
            expectedRubricVersion: 2,
        };
        const publishCommand = {
            expectedContentVersion: 3,
            expectedRubricVersion: 2,
        };

        await reviewAdminQuestion('q1', reviewCommand);
        await publishAdminQuestion('q1', publishCommand);

        expect(api.postData).toHaveBeenNthCalledWith(
            1,
            '/admin/questions/q1/review',
            reviewCommand,
        );
        expect(api.postData).toHaveBeenNthCalledWith(
            2,
            '/admin/questions/q1/publish',
            publishCommand,
        );
        expect(JSON.stringify(api.postData.mock.calls)).not.toContain(
            'actorId',
        );
    });

    it('normalizes transport errors', async () => {
        api.getData.mockRejectedValue(new Error('offline'));
        await expect(getAdminQuestion('q1')).rejects.toBeInstanceOf(ApiError);
    });
});
