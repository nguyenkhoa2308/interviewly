import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { z } from 'zod';
import { QuestionCatalogImportService } from '../modules/question-bank/question-catalog-import.service';
import { PrismaModule } from '../prisma/prisma.module';

const catalogImportEnvSchema = z.object({
    DATABASE_URL: z.string().url(),
});

@Module({
    imports: [
        ConfigModule.forRoot({
            isGlobal: true,
            cache: true,
            validate: (config) => catalogImportEnvSchema.parse(config),
        }),
        PrismaModule,
    ],
    providers: [QuestionCatalogImportService],
})
export class QuestionCatalogImportCliModule {}
