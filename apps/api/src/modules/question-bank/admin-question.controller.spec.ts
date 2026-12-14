import { jest } from '@jest/globals';
import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { AdminQuestionController } from './admin-question.controller';

describe('AdminQuestionController', () => {
    const queries = { list: jest.fn(), detail: jest.fn() };
    const commands = { review: jest.fn(), publish: jest.fn() };
    const controller = new AdminQuestionController(
        queries as never,
        commands as never,
    );

    beforeEach(() => jest.clearAllMocks());

    it('requires ADMIN at controller level', () => {
        expect(Reflect.getMetadata(ROLES_KEY, AdminQuestionController)).toEqual([
            'ADMIN',
        ]);
    });

    it('derives review actor from the authenticated principal', async () => {
        commands.review.mockResolvedValue({ reviewStatus: 'IN_REVIEW' });
        const principal = {
            id: '00000000-0000-4000-8000-000000000001',
            sessionId: 'session',
            email: 'admin@example.test',
            role: 'ADMIN' as const,
        };
        const body = {
            action: 'START_REVIEW' as const,
            expectedContentVersion: 1,
            expectedRubricVersion: 1,
        };

        await controller.review(
            principal,
            '00000000-0000-4000-8000-000000000002',
            body,
        );

        expect(commands.review).toHaveBeenCalledWith(
            '00000000-0000-4000-8000-000000000002',
            principal.id,
            body,
        );
    });
});
