import { ConfigService } from '@nestjs/config';
import pg from 'pg';
import { PrismaService } from '../src/prisma/prisma.service';
import { QuestionCatalogImportService } from '../src/modules/question-bank/question-catalog-import.service';
import {
    importBatchFixture,
    importQuestionFixture,
} from '../src/modules/question-bank/contracts/question-catalog-import.contract.spec';
import { createQuestionIntegrityDatabase } from './helpers/postgres-migration-harness';

const configuredDatabaseUrl =
    process.env.QUESTION_CATALOG_IMPORT_TEST_DATABASE_URL;
const adminDatabaseUrl =
    process.env.QUESTION_CATALOG_IMPORT_TEST_ADMIN_DATABASE_URL;
const describeWithDatabase =
    configuredDatabaseUrl || adminDatabaseUrl ? describe : describe.skip;

describeWithDatabase('question catalog import (PostgreSQL)', () => {
    let prisma: PrismaService;
    let importer: QuestionCatalogImportService;
    let databaseUrl: string;
    let disposeDatabase: (() => Promise<void>) | undefined;
    beforeAll(async () => {
        databaseUrl = configuredDatabaseUrl ?? '';
        if (adminDatabaseUrl) {
            const database =
                await createQuestionIntegrityDatabase(adminDatabaseUrl);
            databaseUrl = database.databaseUrl;
            disposeDatabase = database.dispose;
        }
        prisma = new PrismaService({
            getOrThrow: () => databaseUrl,
        } as ConfigService);
        await prisma.$connect();
        importer = new QuestionCatalogImportService(prisma);
    });
    afterAll(async () => {
        await prisma.$disconnect();
        await disposeDatabase?.();
    });
    beforeEach(async () => {
        await prisma.$executeRawUnsafe(
            'TRUNCATE question_revisions, question_bookmarks, practice_attempts, question_key_points, question_sources, questions, question_topics, users CASCADE',
        );
    });

    it('keeps dry-run read-only, including taxonomy', async () => {
        const report = await importer.run(importBatchFixture);
        expect(report).toMatchObject({
            mode: 'dry-run',
            eligible: true,
            created: 1,
        });
        expect(await prisma.question.count()).toBe(0);
        expect(await prisma.questionTopic.count()).toBe(0);
    });

    it('applies drafts idempotently without changing identity, versions or timestamps', async () => {
        expect((await importer.run(importBatchFixture, true)).created).toBe(1);
        const before = await prisma.question.findUniqueOrThrow({
            where: { externalKey: importQuestionFixture.externalKey },
        });
        const report = await importer.run(importBatchFixture, true);
        const after = await prisma.question.findUniqueOrThrow({
            where: { externalKey: importQuestionFixture.externalKey },
        });
        expect(report.unchanged).toBe(1);
        expect(after).toMatchObject({
            id: before.id,
            contentVersion: before.contentVersion,
            rubricVersion: before.rubricVersion,
            updatedAt: before.updatedAt,
        });
    });

    it('updates editable draft through triggers and preserves bookmark/attempt relations', async () => {
        await importer.run(importBatchFixture, true);
        const question = await prisma.question.findUniqueOrThrow({
            where: { externalKey: importQuestionFixture.externalKey },
        });
        const user = await prisma.user.create({
            data: {
                email: `catalog-${Date.now()}@example.com`,
                passwordHash: 'test',
                fullName: 'Catalog Test',
            },
        });
        await prisma.questionBookmark.create({
            data: { userId: user.id, questionId: question.id },
        });
        await prisma.practiceAttempt.create({
            data: { userId: user.id, questionId: question.id },
        });
        const changed = {
            ...importBatchFixture,
            questions: [
                {
                    ...importQuestionFixture,
                    explanation: `${importQuestionFixture.explanation} Additional detail.`,
                },
            ],
        };
        expect((await importer.run(changed, true)).updated).toBe(1);
        const after = await prisma.question.findUniqueOrThrow({
            where: { id: question.id },
        });
        expect(after.contentVersion).toBeGreaterThan(question.contentVersion);
        expect(
            await prisma.questionBookmark.count({
                where: { questionId: question.id },
            }),
        ).toBe(1);
        expect(
            await prisma.practiceAttempt.count({
                where: { questionId: question.id },
            }),
        ).toBe(1);
        await prisma.user.delete({ where: { id: user.id } });
    });

    it.each([
        ['PUBLISHED', 'APPROVED'],
        ['DRAFT', 'APPROVED'],
        ['DRAFT', 'IN_REVIEW'],
    ] as const)(
        'protects %s/%s questions',
        async (publicationStatus, reviewStatus) => {
            await importer.run(importBatchFixture, true);
            await prisma.$executeRawUnsafe(
                `ALTER TABLE questions DISABLE TRIGGER questions_publication_integrity_trigger`,
            );
            await prisma.question.update({
                where: { externalKey: importQuestionFixture.externalKey },
                data: { publicationStatus, reviewStatus },
            });
            await prisma.$executeRawUnsafe(
                `ALTER TABLE questions ENABLE TRIGGER questions_publication_integrity_trigger`,
            );
            const changed = {
                ...importBatchFixture,
                questions: [
                    {
                        ...importQuestionFixture,
                        explanation: 'A materially changed explanation.',
                    },
                ],
            };
            expect(await importer.run(changed, true)).toMatchObject({
                eligible: false,
                conflicts: 1,
            });
        },
    );

    it('rolls taxonomy back when a question write fails', async () => {
        const cyclicAfterRoot = {
            ...importBatchFixture,
            topics: [
                importBatchFixture.topics[0],
                {
                    key: 'cycle.a',
                    name: 'Cycle A',
                    parentKey: 'cycle.b',
                    sortOrder: 1,
                    isActive: true,
                },
                {
                    key: 'cycle.b',
                    name: 'Cycle B',
                    parentKey: 'cycle.a',
                    sortOrder: 2,
                    isActive: true,
                },
            ],
        };
        await expect(importer.run(cyclicAfterRoot, true)).rejects.toThrow(
            /cyclic/i,
        );
        expect(await prisma.questionTopic.count()).toBe(0);
    });

    it('rechecks locked state and does not overwrite a concurrent review update', async () => {
        await importer.run(importBatchFixture, true);
        const row = await prisma.question.findUniqueOrThrow({
            where: { externalKey: importQuestionFixture.externalKey },
        });
        const admin = await prisma.user.create({
            data: {
                email: `review-admin-${Date.now()}@example.test`,
                passwordHash: 'test',
                fullName: 'Review Admin',
                role: 'ADMIN',
            },
        });
        const editor = new pg.Client({ connectionString: databaseUrl });
        await editor.connect();
        await editor.query('BEGIN');
        await editor.query(
            'SELECT id FROM questions WHERE id = $1 FOR UPDATE',
            [row.id],
        );
        const changed = {
            ...importBatchFixture,
            questions: [
                {
                    ...importQuestionFixture,
                    explanation: 'Concurrent candidate content.',
                },
            ],
        };
        const applying = importer
            .run(changed, true)
            .then((report) => ({ report, error: null }))
            .catch((error: unknown) => ({ report: null, error }));
        await new Promise((resolve) => setTimeout(resolve, 75));
        await editor.query(
            `INSERT INTO question_review_events
                (question_id, actor_user_id, action, previous_status, new_status,
                 content_version, rubric_version)
             VALUES ($1, $2, 'START_REVIEW', 'DRAFT', 'IN_REVIEW', $3, $4)`,
            [row.id, admin.id, row.contentVersion, row.rubricVersion],
        );
        await editor.query(
            "UPDATE questions SET review_status = 'IN_REVIEW' WHERE id = $1",
            [row.id],
        );
        await editor.query('COMMIT');
        await editor.end();
        const outcome = await applying;
        expect(
            outcome.error !== null ||
                (outcome.report?.eligible === false &&
                    outcome.report.conflicts === 1),
        ).toBe(true);
        expect(
            (await prisma.question.findUniqueOrThrow({ where: { id: row.id } }))
                .explanation,
        ).toBe(importQuestionFixture.explanation);
    });

    it('reports taxonomy conflicts and exact/near duplicates without merging', async () => {
        await importer.run(importBatchFixture, true);
        const conflicting = {
            ...importBatchFixture,
            topics: [
                { ...importBatchFixture.topics[0], name: 'Changed Identity' },
            ],
            questions: [
                {
                    ...importQuestionFixture,
                    externalKey: 'javascript.runtime.event-loop.002',
                },
            ],
        };
        expect(await importer.run(conflicting)).toMatchObject({
            eligible: false,
        });
        const duplicate = {
            ...importBatchFixture,
            topics: [],
            questions: [
                {
                    ...importQuestionFixture,
                    externalKey: 'javascript.runtime.event-loop.003',
                },
            ],
        };
        expect(
            (await importer.run(duplicate)).suspectedDuplicates.length,
        ).toBeGreaterThan(0);
    });
});
