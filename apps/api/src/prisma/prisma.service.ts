import {
    BeforeApplicationShutdown,
    Injectable,
    OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

@Injectable()
export class PrismaService
    extends PrismaClient
    implements OnModuleInit, BeforeApplicationShutdown
{
    constructor(configService: ConfigService) {
        const adapter = new PrismaPg({
            connectionString: configService.getOrThrow<string>('DATABASE_URL'),
            // The pg adapter serializes Date parameters in UTC without an offset.
            // Keep timestamptz writes and period bounds independent of the server zone.
            options: '-c timezone=UTC',
        });

        super({ adapter });
    }

    async onModuleInit(): Promise<void> {
        await this.$connect();
    }

    async beforeApplicationShutdown(): Promise<void> {
        await this.$disconnect();
    }
}
