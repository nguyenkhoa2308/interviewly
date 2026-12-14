import { ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { jest } from '@jest/globals';
import { QuestionReviewCommandService } from '../modules/question-bank/question-review-command.service';
import { TrustedReviewPrismaService } from './trusted-review-prisma.service';

describe('TrustedReviewPrismaService', () => {
    it('fails closed without falling back to DATABASE_URL', () => {
        const config = {
            get: jest.fn((key: string) =>
                key === 'DATABASE_URL'
                    ? 'postgresql://runtime:secret@localhost/runtime'
                    : undefined,
            ),
        } as unknown as ConfigService;
        const service = new TrustedReviewPrismaService(config);

        expect(() => service.getClient()).toThrow(ServiceUnavailableException);
        expect(config.get).toHaveBeenCalledWith('REVIEW_DATABASE_URL');
        expect(config.get).not.toHaveBeenCalledWith('DATABASE_URL');
    });

    it('returns controlled 503 only when a review write is attempted', async () => {
        const service = new TrustedReviewPrismaService({
            get: jest.fn(() => undefined),
        } as unknown as ConfigService);
        const commands = new QuestionReviewCommandService(service);

        await expect(
            commands.publish(
                '00000000-0000-4000-8000-000000000001',
                1,
                1,
            ),
        ).rejects.toMatchObject({ status: 503 });
    });
});
