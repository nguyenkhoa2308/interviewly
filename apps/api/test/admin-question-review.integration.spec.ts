import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { ConfigService } from '@nestjs/config';
import pg from 'pg';
import { PrismaService } from '../src/prisma/prisma.service';
import { TrustedReviewPrismaService } from '../src/prisma/trusted-review-prisma.service';
import { QuestionCatalogImportService } from '../src/modules/question-bank/question-catalog-import.service';
import { QuestionReviewCommandService } from '../src/modules/question-bank/question-review-command.service';
import { QuestionBankService } from '../src/modules/question-bank/question-bank.service';
import { AdminQuestionQueryService } from '../src/modules/question-bank/admin-question-query.service';
import {
    importBatchFixture,
    importQuestionFixture,
} from '../src/modules/question-bank/contracts/question-catalog-import.contract.spec';
import { createQuestionIntegrityDatabase } from './helpers/postgres-migration-harness';

const adminDatabaseUrl = process.env.ADMIN_REVIEW_TEST_ADMIN_DATABASE_URL;
const describeWithDatabase = adminDatabaseUrl ? describe : describe.skip;

describeWithDatabase(
    'ADMIN review with least-privilege PostgreSQL roles',
    () => {
        let databaseUrl: string;
        let dispose: () => Promise<void>;
        let admin: pg.Client;
        let runtimePrisma: PrismaService;
        let importerPrisma: PrismaService;
        let trusted: TrustedReviewPrismaService;
        let commands: QuestionReviewCommandService;
        let publicQuestions: QuestionBankService;
        let adminQueries: AdminQuestionQueryService;
        let adminId: string;
        let questionId: string;
        let contentVersion: number;
        let rubricVersion: number;

        beforeAll(async () => {
            const database = await createQuestionIntegrityDatabase(
                adminDatabaseUrl!,
            );
            databaseUrl = database.databaseUrl;
            dispose = database.dispose;
            admin = new pg.Client({ connectionString: databaseUrl });
            await admin.connect();

            for (const name of [
                '00-create-group-roles.sql',
                '10-transfer-application-ownership.sql',
                '20-grant-application-privileges.sql',
                '30-verify-role-isolation.sql',
            ]) {
                const sql = await readFile(
                    resolve(process.cwd(), 'prisma', 'roles', name),
                    'utf8',
                );
                await admin.query(sql.replace(/^\\.*$/gm, ''));
            }

            const createdAdmin = await admin.query<{ id: string }>(
                `INSERT INTO users (email, password_hash, full_name, role)
             VALUES ('review-admin@example.test', 'test', 'Review Admin', 'ADMIN')
             RETURNING id`,
            );
            adminId = createdAdmin.rows[0].id;

            importerPrisma = prismaForRole(databaseUrl, 'interviewly_importer');
            await importerPrisma.$connect();
            const importer = new QuestionCatalogImportService(importerPrisma);
            expect((await importer.run(importBatchFixture, true)).created).toBe(
                1,
            );
            const importedQuestion =
                await importerPrisma.question.findUniqueOrThrow({
                    where: { externalKey: importQuestionFixture.externalKey },
                    select: {
                        id: true,
                        contentVersion: true,
                        rubricVersion: true,
                    },
                });
            questionId = importedQuestion.id;
            contentVersion = importedQuestion.contentVersion;
            rubricVersion = importedQuestion.rubricVersion;

            runtimePrisma = prismaForRole(databaseUrl, 'interviewly_runtime');
            await runtimePrisma.$connect();
            publicQuestions = new QuestionBankService(
                runtimePrisma,
                new ConfigService(
                    { NODE_ENV: 'production' },
                    { skipProcessEnv: true },
                ),
            );
            adminQueries = new AdminQuestionQueryService(runtimePrisma);

            trusted = new TrustedReviewPrismaService({
                get: (key: string) =>
                    key === 'REVIEW_DATABASE_URL'
                        ? urlForRole(databaseUrl, 'interviewly_reviewer')
                        : undefined,
            } as ConfigService);
            commands = new QuestionReviewCommandService(trusted);
        });

        afterAll(async () => {
            await trusted?.beforeApplicationShutdown();
            await runtimePrisma?.$disconnect();
            await importerPrisma?.$disconnect();
            await admin?.end();
            await dispose?.();

            const cleanup = new pg.Client({
                connectionString: adminDatabaseUrl,
            });
            await cleanup.connect();
            await cleanup.query(
                'DROP ROLE IF EXISTS interviewly_runtime, interviewly_importer, interviewly_reviewer, interviewly_migrator, interviewly_owner',
            );
            await cleanup.end();
        });

        it('rejects invalid and stale review commands atomically', async () => {
            await expect(
                commands.review(questionId, adminId, {
                    action: 'APPROVE',
                    expectedContentVersion: contentVersion,
                    expectedRubricVersion: rubricVersion,
                }),
            ).rejects.toMatchObject({ status: 409 });
            await expect(
                commands.review(
                    questionId,
                    '00000000-0000-4000-8000-000000000099',
                    {
                        action: 'START_REVIEW',
                        expectedContentVersion: contentVersion,
                        expectedRubricVersion: rubricVersion,
                    },
                ),
            ).rejects.toMatchObject({ status: 409 });
            await expect(
                commands.review(questionId, adminId, {
                    action: 'START_REVIEW',
                    expectedContentVersion: 999,
                    expectedRubricVersion: 1,
                }),
            ).rejects.toMatchObject({ status: 409 });
            expect(
                await runtimePrisma.questionReviewEvent.count({
                    where: { questionId },
                }),
            ).toBe(0);
            expect(
                await runtimePrisma.question.findUniqueOrThrow({
                    where: { id: questionId },
                    select: { reviewStatus: true },
                }),
            ).toEqual({ reviewStatus: 'DRAFT' });
        });

        it('commits every valid transition with actor evidence and preserves verifiedAt', async () => {
            const command = async (
                action:
                    | 'START_REVIEW'
                    | 'APPROVE'
                    | 'REQUEST_CHANGES'
                    | 'REJECT'
                    | 'REOPEN',
                reason?: string,
            ) =>
                commands.review(questionId, adminId, {
                    action,
                    expectedContentVersion: contentVersion,
                    expectedRubricVersion: rubricVersion,
                    reason,
                });

            const concurrentStarts = await Promise.allSettled([
                command('START_REVIEW'),
                command('START_REVIEW'),
            ]);
            expect(
                concurrentStarts.filter(
                    (result) => result.status === 'fulfilled',
                ),
            ).toHaveLength(1);
            expect(
                concurrentStarts.filter(
                    (result) => result.status === 'rejected',
                ),
            ).toHaveLength(1);
            await command('REQUEST_CHANGES', 'Needs a clearer explanation.');
            await command('REOPEN');
            await command('REJECT', 'Technical reasoning is incomplete.');
            await command('REOPEN');
            const approved = await command('APPROVE');

            expect(approved).toMatchObject({
                reviewStatus: 'APPROVED',
                approvedContentVersion: contentVersion,
                approvedRubricVersion: rubricVersion,
                verifiedAt: null,
            });
            const events = await runtimePrisma.questionReviewEvent.findMany({
                where: { questionId },
                orderBy: { createdAt: 'asc' },
            });
            expect(events.map((event) => event.action)).toEqual([
                'START_REVIEW',
                'REQUEST_CHANGES',
                'REOPEN',
                'REJECT',
                'REOPEN',
                'APPROVE',
            ]);
            expect(events.every((event) => event.actorUserId === adminId)).toBe(
                true,
            );
            expect(events[1].reason).toBe('Needs a clearer explanation.');

            const queue = await adminQueries.list({
                reviewStatus: 'APPROVED',
                sort: 'UPDATED_DESC',
                page: 1,
                limit: 20,
            });
            expect(queue.items).toHaveLength(1);
            expect(queue.items[0]).not.toHaveProperty('referenceAnswer');
            expect(queue.items[0]).not.toHaveProperty('evaluationRubric');
            const detail = await adminQueries.detail(questionId);
            expect(detail.referenceAnswer).toBe(
                importQuestionFixture.referenceAnswer,
            );
            expect(detail.reviewEvents).toHaveLength(6);
        });

        it('publishes only after committed approval and preserves public confidentiality', async () => {
            await expect(
                commands.publish(questionId, contentVersion, rubricVersion),
            ).resolves.toMatchObject({
                publicationStatus: 'PUBLISHED',
            });
            await expect(
                commands.publish(questionId, contentVersion, rubricVersion),
            ).rejects.toMatchObject({ status: 409 });

            const publicDetail = await publicQuestions.detail(
                adminId,
                questionId,
            );
            expect(publicDetail.referenceAnswer).toBe(
                importQuestionFixture.referenceAnswer,
            );
            expect(publicDetail).not.toHaveProperty('explanation');
            expect(publicDetail).not.toHaveProperty('evaluationRubric');
            expect(publicDetail).not.toHaveProperty('reviewStatus');
            expect(publicDetail).not.toHaveProperty('approvedContentVersion');
        });

        it('enforces runtime and reviewer database privilege boundaries', async () => {
            const reviewer = new pg.Client({
                connectionString: urlForRole(
                    databaseUrl,
                    'interviewly_reviewer',
                ),
            });
            const runtime = new pg.Client({
                connectionString: urlForRole(
                    databaseUrl,
                    'interviewly_runtime',
                ),
            });
            await reviewer.connect();
            await runtime.connect();
            await expect(
                reviewer.query(
                    'UPDATE questions SET content = content WHERE id = $1',
                    [questionId],
                ),
            ).rejects.toMatchObject({ code: '42501' });
            await expect(
                reviewer.query(
                    'DELETE FROM question_review_events WHERE question_id = $1',
                    [questionId],
                ),
            ).rejects.toMatchObject({ code: '42501' });
            await expect(
                runtime.query(
                    `INSERT INTO question_review_events
                 (question_id, actor_user_id, action, previous_status, new_status,
                  content_version, rubric_version)
                 VALUES ($1, $2, 'START_REVIEW', 'DRAFT', 'IN_REVIEW', $3, $4)`,
                    [questionId, adminId, contentVersion, rubricVersion],
                ),
            ).rejects.toMatchObject({ code: '42501' });
            await reviewer.end();
            await runtime.end();
        });
    },
);

function urlForRole(databaseUrl: string, role: string) {
    const url = new URL(databaseUrl);
    url.searchParams.set('options', `-c role=${role}`);
    return url.toString();
}

function prismaForRole(databaseUrl: string, role: string) {
    return new PrismaService({
        getOrThrow: () => urlForRole(databaseUrl, role),
    } as ConfigService);
}
