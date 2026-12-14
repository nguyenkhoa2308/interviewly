import {
    BeforeApplicationShutdown,
    Injectable,
    ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

/**
 * Dedicated connection boundary for future trusted review commands.
 *
 * This provider is intentionally not registered in AppModule. Task 11.3A.5.3
 * must import it only from the trusted review-command module and must derive
 * actor identity from the authenticated principal, never from request input.
 */
@Injectable()
export class TrustedReviewPrismaService
    implements BeforeApplicationShutdown
{
    private client?: PrismaClient;

    constructor(configService: ConfigService) {
        this.databaseUrl = configService.get<string>('REVIEW_DATABASE_URL');
    }

    private readonly databaseUrl: string | undefined;

    getClient(): PrismaClient {
        if (!this.databaseUrl) {
            throw new ServiceUnavailableException({
                code: 'REVIEW_DATABASE_UNAVAILABLE',
                message: 'Trusted review operations are not configured.',
            });
        }
        this.client ??= new PrismaClient({
            adapter: new PrismaPg({ connectionString: this.databaseUrl }),
        });
        return this.client;
    }

    async beforeApplicationShutdown(): Promise<void> {
        await this.client?.$disconnect();
    }
}
