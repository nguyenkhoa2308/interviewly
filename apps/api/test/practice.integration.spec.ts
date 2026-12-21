import { jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { ResponseInterceptor } from '../src/common/interceptors/response.interceptor';
import { AuthService } from '../src/modules/auth/auth.service';
import { JwtStrategy } from '../src/modules/auth/strategies/jwt.strategy';
import { hashValue } from '../src/modules/auth/utils/hash.util';
import type { AiProvider } from '../src/modules/ai/ai-provider.types';
import { MailService } from '../src/modules/mail/mail.service';
import { PracticeService } from '../src/modules/question-bank/practice.service';
import {
    ListQuestionsQueryDto,
    QuestionListSort,
} from '../src/modules/question-bank/dto/list-questions-query.dto';
import { QuestionBankService } from '../src/modules/question-bank/question-bank.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { SkillProgressController } from '../src/modules/skill-progress/skill-progress.controller';
import { SkillProgressRepository } from '../src/modules/skill-progress/skill-progress.repository';
import { SkillProgressService } from '../src/modules/skill-progress/skill-progress.service';
import { createQuestionIntegrityDatabase } from './helpers/postgres-migration-harness';

const databaseUrl = process.env.PRACTICE_TEST_ADMIN_DATABASE_URL;
const describeWithDatabase = databaseUrl ? describe : describe.skip;
const user = '10000000-0000-4000-8000-000000000001';
const legacyAttempt = '40000000-0000-4000-8000-000000000004';

// This suite exercises the real JWT guard and controller without the app's global
// throttler. Jest cannot load the throttler's CommonJS Nest 12 dependency graph.
jest.unstable_mockModule('@nestjs/throttler', () => ({
    Throttle: () => () => undefined,
}));
const { PracticeController } =
    await import('../src/modules/question-bank/practice.controller');

describeWithDatabase('Practice snapshot and evaluation on PostgreSQL', () => {
    let db: PrismaService;
    let service: PracticeService;
    let dispose: () => Promise<void>;
    let questionId: string;
    let otherUser: string;
    const generateStructured = jest.fn<AiProvider['generateStructured']>();
    const score = {
        score: 8,
        feedback: {
            schemaVersion: 1,
            summary: 'Đúng cơ chế chính.',
            strengths: [],
            improvements: [
                { area: 'Điều kiện', suggestion: 'Giải thích giới hạn.' },
            ],
        },
    };

    beforeAll(async () => {
        const database = await createQuestionIntegrityDatabase(databaseUrl!);
        dispose = database.dispose;
        const config = new ConfigService(
            {
                DATABASE_URL: database.databaseUrl,
                NODE_ENV: 'development',
                QUESTION_BANK_DEV_PREVIEW: true,
            },
            { skipProcessEnv: true },
        );
        db = new PrismaService(config);
        service = new PracticeService(db, new QuestionBankService(db, config), {
            providerName: 'test',
            modelName: 'test',
            generateStructured,
        });
        otherUser = randomUUID();
        await db.user.create({
            data: {
                id: otherUser,
                email: 'practice-second@example.test',
                passwordHash: 'test',
                fullName: 'Test',
            },
        });
    }, 60_000);

    beforeEach(async () => {
        generateStructured
            .mockReset()
            .mockResolvedValue({ data: score, modelName: 'test' });
        const question = await db.question.create({
            data: {
                content: 'Explain the original behavior.',
                referenceAnswer: 'Original answer.',
                category: 'TECHNICAL',
                difficulty: 'MEDIUM',
                topic: 'Topic',
                targetRole: 'Developer',
                keyPoints: {
                    create: {
                        key: 'private',
                        description: 'Private expected point',
                        sortOrder: 0,
                    },
                },
            },
        });
        questionId = question.id;
    });

    afterAll(async () => {
        await db?.$disconnect();
        await dispose?.();
    });

    async function submission() {
        const question = await service.question(questionId);
        return {
            attemptId: randomUUID(),
            questionId,
            answer: 'A real answer',
            contentVersion: question.contentVersion,
            rubricVersion: question.rubricVersion,
        };
    }

    it('selects unique visible round questions, preferring unseen then least recently practiced', async () => {
        const learner = await db.user.create({
            data: {
                email: 'practice-round@example.test',
                passwordHash: 'test',
                fullName: 'Round',
            },
            select: { id: true },
        });
        const [older, recent, unseen, archived] = await Promise.all(
            ['Older', 'Recent', 'Unseen', 'Archived'].map((content) =>
                db.question.create({
                    data: {
                        content,
                        category: 'TECHNICAL',
                        topic: 'Round',
                        difficulty: 'EASY',
                        targetRole: 'Developer',
                    },
                    select: { id: true },
                }),
            ),
        );
        await db.question.update({
            where: { id: archived.id },
            data: { publicationStatus: 'ARCHIVED' },
        });
        await db.practiceAttempt.createMany({
            data: [
                {
                    userId: learner.id,
                    questionId: older.id,
                    submittedAt: new Date('2024-01-01T00:00:00Z'),
                },
                {
                    userId: learner.id,
                    questionId: recent.id,
                    submittedAt: new Date('2024-02-01T00:00:00Z'),
                },
                {
                    userId: learner.id,
                    questionId,
                    submittedAt: new Date('2024-03-01T00:00:00Z'),
                },
                {
                    userId: otherUser,
                    questionId: unseen.id,
                    submittedAt: new Date('2024-03-02T00:00:00Z'),
                },
            ].map((item) => ({
                ...item,
                status: 'EVALUATING' as const,
                processingAt: item.submittedAt,
                answerText: 'Fixture answer',
            })),
        });

        const { items } = await service.round(learner.id);
        expect(items).toHaveLength(5);
        const ids = items.map(({ id }) => id);
        expect(new Set(ids).size).toBe(5);
        expect(ids.slice(0, 2)).toEqual(
            expect.arrayContaining([
                unseen.id,
                '20000000-0000-4000-8000-000000000002',
            ]),
        );
        expect(ids.slice(2)).toEqual([older.id, recent.id, questionId]);
        expect(ids).not.toContain(archived.id);
        expect(Object.keys(items[0]).sort()).toEqual([
            'content',
            'id',
            'topic',
        ]);
        await db.question.create({
            data: {
                content: 'Another unseen question',
                category: 'TECHNICAL',
                topic: 'Round',
                difficulty: 'EASY',
                targetRole: 'Developer',
            },
        });
        const capped = await service.round(learner.id);
        expect(capped.items).toHaveLength(5);
        expect(capped.items.map(({ id }) => id)).not.toContain(questionId);
        const topicRound = await service.round(learner.id, {
            topic: 'Round',
            difficulty: 'EASY',
            firstQuestionId: older.id,
        });
        expect(topicRound.items[0].id).toBe(older.id);
        expect(topicRound.items.map(({ id }) => id)).toEqual(
            expect.arrayContaining([older.id, recent.id, unseen.id]),
        );
        expect(topicRound.items.map(({ topic }) => topic)).toEqual(
            Array(4).fill('Round'),
        );
        await expect(
            service.round(learner.id, {
                topic: 'Round',
                firstQuestionId: questionId,
            }),
        ).rejects.toMatchObject({ status: 404 });
        await db.questionBookmark.createMany({
            data: [
                { userId: learner.id, questionId: older.id },
                { userId: learner.id, questionId: unseen.id },
                { userId: otherUser, questionId: recent.id },
            ],
        });
        const savedRound = await service.round(learner.id, {
            saved: 'true',
            firstQuestionId: older.id,
        });
        expect(savedRound.items.map(({ id }) => id)).toEqual([
            older.id,
            unseen.id,
        ]);
        await expect(service.savedSummary(learner.id)).resolves.toEqual({
            saved: 2,
            practiced: 1,
            averageScore: null,
        });
        const unseenRound = await service.round(learner.id, {
            saved: 'true',
            practiced: 'false',
            size: 1,
        });
        expect(unseenRound.items.map(({ id }) => id)).toEqual([unseen.id]);
        await expect(
            service.round(learner.id, {
                saved: 'true',
                firstQuestionId: recent.id,
            }),
        ).rejects.toMatchObject({ status: 404 });
        expect(generateStructured).not.toHaveBeenCalled();
    });

    it('groups visible catalog topics consistently in counts, lists and rounds', async () => {
        const keys = ['react.core', 'broad.react-state', 'uncategorized.topic'];
        const topics = await Promise.all(
            keys.map((key) =>
                db.questionTopic.create({ data: { key, name: key } }),
            ),
        );
        const [core, rendering, ungrouped, archived] = await Promise.all(
            [topics[0], topics[1], topics[2], topics[0]].map(({ id }, index) =>
                db.question.create({
                    data: {
                        content: `Group fixture ${index}`,
                        primaryTopicId: id,
                        topic: 'Shared display label',
                        category: 'TECHNICAL',
                        difficulty: 'MEDIUM',
                        targetRole: 'Developer',
                    },
                }),
            ),
        );
        await db.question.update({
            where: { id: archived.id },
            data: { publicationStatus: 'ARCHIVED' },
        });
        const config = new ConfigService(
            { NODE_ENV: 'development', QUESTION_BANK_DEV_PREVIEW: true },
            { skipProcessEnv: true },
        );
        const bank = new QuestionBankService(db, config);
        const groups = await service.topicGroups();
        expect(groups).toContainEqual({
            key: 'frontend',
            label: 'Frontend & Web',
            count: 2,
        });
        expect(groups.some(({ key }) => key === 'architecture')).toBe(false);
        const page = { page: 1, limit: 50, sort: QuestionListSort.NEWEST };
        const list = await bank.list(user, { ...page, topicGroup: 'frontend' });
        expect(list.pagination.total).toBe(2);
        expect(list.items.map(({ id }) => id).sort()).toEqual(
            [core.id, rendering.id].sort(),
        );
        const round = await service.round(user, {
            topicGroup: 'frontend',
            firstQuestionId: rendering.id,
        });
        expect(round.items.map(({ id }) => id)).toEqual([
            rendering.id,
            core.id,
        ]);
        const other = await bank.list(user, { ...page, topicGroup: 'other' });
        expect(other.pagination.total).toBe(
            groups.find(({ key }) => key === 'other')?.count,
        );
        expect(other.items.map(({ id }) => id)).toEqual(
            expect.arrayContaining([ungrouped.id, questionId]),
        );
        const otherRound = await service.round(user, {
            topicGroup: 'other',
            firstQuestionId: ungrouped.id,
        });
        expect(otherRound.items[0]?.id).toBe(ungrouped.id);
        expect(otherRound.items.map(({ id }) => id)).not.toEqual(
            expect.arrayContaining([rendering.id]),
        );

        const mixed = await db.questionTopic.create({
            data: { key: 'broad.vue-angular', name: 'Vue & Angular' },
        });
        const node = await db.questionTopic.create({
            data: { key: 'broad.node-streams', name: 'Node.js' },
        });
        const [vue, angular] = await Promise.all(
            [
                {
                    id: mixed.id,
                    externalKey: 'broad.vue-angular.vue-reactivity.001',
                },
                {
                    id: mixed.id,
                    externalKey: 'broad.vue-angular.angular-signals.001',
                },
                { id: node.id, externalKey: 'fixture.node.001' },
            ].map(({ id, ...data }) =>
                db.question.create({
                    data: {
                        ...data,
                        primaryTopicId: id,
                        content: data.externalKey,
                        topic: 'Shared display label',
                        category: 'TECHNICAL',
                        difficulty: 'MEDIUM',
                        targetRole: 'Developer',
                    },
                }),
            ),
        );
        await db.question.update({
            where: { id: angular.id },
            data: { publicationStatus: 'ARCHIVED' },
        });
        expect(
            (await bank.filterOptions('frontend')).technologies.map(
                ({ value }) => value,
            ),
        ).toEqual(['react', 'vue']);
        const scoped = {
            topicGroup: 'frontend' as const,
            technologies: ['react'],
        };
        const filtered = await bank.list(user, { ...page, ...scoped });
        expect(filtered.pagination.total).toBe(2);
        expect(filtered.items.map(({ id }) => id).sort()).toEqual(
            [core.id, rendering.id].sort(),
        );
        await expect(
            service.round(user, { ...scoped, firstQuestionId: rendering.id }),
        ).resolves.toMatchObject({
            items: [{ id: rendering.id }, { id: core.id }],
        });
        await expect(
            service.round(user, { ...scoped, firstQuestionId: vue.id }),
        ).rejects.toMatchObject({ status: 404 });
        const combined = await service.round(user, {
            ...scoped,
            technologies: ['react', 'vue'],
        });
        expect(combined.items.map(({ id }) => id).sort()).toEqual(
            [core.id, rendering.id, vue.id].sort(),
        );
    });

    it('uses every matching question in the selected topic order while random rounds stay bounded', async () => {
        const topic = await db.questionTopic.create({
            data: {
                key: 'broad.typescript-advanced',
                name: 'TypeScript nâng cao',
            },
        });
        const defaults = {
            primaryTopicId: topic.id,
            topic: topic.name,
            targetRole: 'Developer',
            category: 'TECHNICAL' as const,
        };
        const items = await Promise.all(
            Array.from({ length: 12 }, (_, index) =>
                db.question.create({
                    data: {
                        ...defaults,
                        content: `Question ${index + 1}`,
                        difficulty: 'MEDIUM',
                        createdAt: new Date(Date.UTC(2025, 0, index + 1)),
                    },
                }),
            ),
        );
        await db.question.create({
            data: {
                ...defaults,
                content: 'Different difficulty',
                difficulty: 'HARD',
            },
        });
        const archived = await db.question.create({
            data: {
                ...defaults,
                content: 'Hidden question',
                difficulty: 'MEDIUM',
            },
        });
        await db.question.update({
            where: { id: archived.id },
            data: { publicationStatus: 'ARCHIVED' },
        });

        const filters = {
            topicGroup: 'frontend' as const,
            technologies: ['typescript'],
            difficulty: 'MEDIUM' as const,
        };
        const ids = items.map(({ id }) => id);
        const round = await service.round(user, {
            mode: 'topic',
            sort: QuestionListSort.OLDEST,
            ...filters,
        });
        expect(round.items.map(({ id }) => id)).toEqual(ids);
        const fromLast = await service.round(user, {
            mode: 'topic',
            sort: QuestionListSort.OLDEST,
            ...filters,
            firstQuestionId: ids[11],
        });
        expect(fromLast.items.map(({ id }) => id)).toEqual([
            ids[11],
            ...ids.slice(0, 11),
        ]);
        await expect(
            service.round(user, {
                mode: 'topic',
                ...filters,
                firstQuestionId: archived.id,
            }),
        ).rejects.toMatchObject({ status: 404 });
        expect((await service.round(user, filters)).items).toHaveLength(5);
        expect(
            (await service.round(user, { ...filters, size: 10 })).items,
        ).toHaveLength(10);
    });

    it('combines selected topics and technologies while preserving difficulty and visibility', async () => {
        const [typescript, web, javascript] = await Promise.all(
            [
                { topic: 'Selected TypeScript' },
                { topic: 'Selected Web' },
                {
                    topic: 'Selected JavaScript',
                    externalKey: 'javascript.closure-state.001',
                },
                { topic: 'Unselected' },
                {
                    topic: 'Selected TypeScript',
                    publicationStatus: 'ARCHIVED' as const,
                },
                { topic: 'Selected TypeScript', difficulty: 'HARD' as const },
            ].map((item) =>
                db.question.create({
                    data: {
                        content: 'Explain this topic.',
                        category: 'TECHNICAL',
                        targetRole: 'Developer',
                        difficulty: 'MEDIUM',
                        ...item,
                    },
                    select: { id: true },
                }),
            ),
        );
        const { items } = await service.round(otherUser, {
            topics: ['Selected TypeScript', 'Selected Web'],
            technologies: ['javascript'],
            difficulty: 'MEDIUM',
            practiced: 'false',
        });
        const ids = items.map(({ id }) => id);
        expect(ids.sort()).toEqual(
            [typescript.id, web.id, javascript.id].sort(),
        );
    });

    it('persists a protected snapshot once under concurrent identical submissions', async () => {
        const input = await submission();
        const results = await Promise.all([
            service.submit(user, input),
            service.submit(user, input),
        ]);
        expect(results.every((result) => result.id === input.attemptId)).toBe(
            true,
        );
        expect(generateStructured).toHaveBeenCalledTimes(1);
        const detail = await service.detail(user, input.attemptId);
        expect(detail).toMatchObject({
            status: 'COMPLETED',
            score: 8,
            practiceCount: 1,
            referenceAnswer: 'Original answer.',
        });
        expect(JSON.stringify(detail)).not.toMatch(
            /Private expected point|questionSnapshot|evaluationRubric|keyPoints/,
        );
        await expect(
            db.practiceAttempt.update({
                where: { id: input.attemptId },
                data: { questionSnapshot: {} },
            }),
        ).rejects.toThrow();
        await expect(
            db.practiceAttempt.update({
                where: { id: input.attemptId },
                data: { answerText: 'Changed' },
            }),
        ).rejects.toThrow();
        await expect(
            service.submit(user, { ...input, answer: 'Different' }),
        ).rejects.toMatchObject({ status: 409 });
        await expect(service.submit(otherUser, input)).rejects.toMatchObject({
            status: 409,
        });
        await expect(
            service.retry(user, input.attemptId),
        ).rejects.toMatchObject({ status: 409 });
    });

    it('rejects a stale version before creating an attempt or calling AI', async () => {
        const input = await submission();
        await db.question.update({
            where: { id: questionId },
            data: { content: 'Changed' },
        });
        await expect(service.submit(user, input)).rejects.toMatchObject({
            status: 409,
        });
        expect(
            await db.practiceAttempt.findUnique({
                where: { id: input.attemptId },
            }),
        ).toBeNull();
        expect(generateStructured).not.toHaveBeenCalled();
    });

    it('discards an in-flight evaluation result after deleting the attempt', async () => {
        const input = await submission();
        const started = Promise.withResolvers<void>();
        const result =
            Promise.withResolvers<
                Awaited<ReturnType<AiProvider['generateStructured']>>
            >();
        generateStructured.mockImplementationOnce(() => {
            started.resolve();
            return result.promise;
        });
        const evaluation = service.submit(otherUser, input);
        const outcome = expect(evaluation).rejects.toMatchObject({
            status: 404,
        });
        await started.promise;
        try {
            await expect(
                service.deleteAttempts(otherUser, {
                    scope: 'selected',
                    ids: [input.attemptId],
                }),
            ).resolves.toEqual({ deleted: 1 });
        } finally {
            result.resolve({ data: score, modelName: 'test' });
        }
        await outcome;
        const row = await db.practiceAttempt.findUniqueOrThrow({
            where: { id: input.attemptId },
        });
        expect(row.deletedAt).toBeInstanceOf(Date);
        expect(row.score).toBeNull();
        expect(row.evaluationData).toBeNull();
    });

    it('keeps the original snapshot on retry and hides archived attempts', async () => {
        generateStructured.mockResolvedValueOnce({
            data: { score: 99 },
            modelName: 'test',
        });
        const input = await submission();
        const failed = await service.submit(user, input);
        expect(failed).toMatchObject({
            status: 'FAILED',
            canRetry: true,
            score: null,
            referenceAnswer: null,
        });
        await expect(
            service.detail(otherUser, input.attemptId),
        ).rejects.toMatchObject({ status: 404 });
        await expect(
            service.retry(otherUser, input.attemptId),
        ).rejects.toMatchObject({ status: 404 });
        await db.question.update({
            where: { id: questionId },
            data: { content: 'Changed', referenceAnswer: 'New answer' },
        });
        const results = await Promise.allSettled([
            service.retry(user, input.attemptId),
            service.retry(user, input.attemptId),
        ]);
        expect(results.some((result) => result.status === 'fulfilled')).toBe(
            true,
        );
        expect(generateStructured).toHaveBeenCalledTimes(2);
        expect(generateStructured.mock.calls[1][0].prompt).toBe(
            generateStructured.mock.calls[0][0].prompt,
        );
        expect(await service.detail(user, input.attemptId)).toMatchObject({
            status: 'COMPLETED',
            question: { content: 'Explain the original behavior.' },
            referenceAnswer: 'Original answer.',
        });
        const history = await service.history(user, { page: 1, limit: 1 });
        expect(history.items).toHaveLength(1);
        expect(history.pagination.total).toBeGreaterThan(1);
        await db.question.update({
            where: { id: questionId },
            data: { publicationStatus: 'ARCHIVED' },
        });
        await expect(
            service.detail(user, input.attemptId),
        ).rejects.toMatchObject({ status: 404 });
        expect(
            (await service.history(user, { page: 1, limit: 50 })).items.some(
                (row) => row.id === input.attemptId,
            ),
        ).toBe(false);
    });

    it('searches visible historical text before pagination and preserves ownership and filters', async () => {
        const token = `MVCC-${randomUUID()}%`;
        await db.question.update({
            where: { id: questionId },
            data: { content: token, topic: 'Database snapshots' },
        });
        const older = await service.submit(user, await submission());
        const newer = await service.submit(user, await submission());
        await service.submit(otherUser, await submission());
        const deleted = await service.submit(user, await submission());
        await service.deleteAttempts(user, {
            scope: 'selected',
            ids: [deleted.id],
        });
        await db.question.update({
            where: { id: questionId },
            data: { content: 'New live wording', topic: 'New live topic' },
        });

        const filters = {
            search: token.toLowerCase(),
            days: 7 as const,
            status: 'COMPLETED' as const,
            limit: 1,
        };
        const first = await service.history(user, { ...filters, page: 1 });
        const second = await service.history(user, { ...filters, page: 2 });
        expect(await service.detail(user, newer.id)).toMatchObject({
            practiceCount: 2,
        });
        expect(first.pagination).toMatchObject({ total: 2, totalPages: 2 });
        expect(second.pagination).toMatchObject({ total: 2, totalPages: 2 });
        expect([first.items[0].id, second.items[0].id].sort()).toEqual(
            [older.id, newer.id].sort(),
        );
        expect(first.items[0].question?.content).toBe(token);
        expect(
            await service.history(user, { ...filters, page: 3 }),
        ).toMatchObject({ items: [], pagination: { total: 2 } });
        expect(
            (
                await service.history(user, {
                    ...filters,
                    search: 'database snapshots',
                    page: 1,
                })
            ).pagination.total,
        ).toBeGreaterThanOrEqual(2);
        expect(
            (
                await service.history(user, {
                    ...filters,
                    search: token.replace('%', '_'),
                    page: 1,
                })
            ).pagination.total,
        ).toBe(0);
        expect(
            (
                await service.history(user, {
                    ...filters,
                    search: 'New live wording',
                    page: 1,
                })
            ).pagination.total,
        ).toBe(0);
        expect(
            (
                await service.history(user, {
                    ...filters,
                    status: 'FAILED',
                    page: 1,
                })
            ).pagination.total,
        ).toBe(0);

        await db.question.update({
            where: { id: questionId },
            data: { publicationStatus: 'ARCHIVED' },
        });
        expect(
            (await service.history(user, { ...filters, page: 1 })).pagination
                .total,
        ).toBe(0);
    });

    it('keeps legacy attempts without inventing snapshot provenance', async () => {
        const detail = await service.detail(user, legacyAttempt);
        expect(detail).toMatchObject({
            question: null,
            referenceAnswer: null,
            feedback: null,
            canRetry: false,
        });
        await expect(service.retry(user, legacyAttempt)).rejects.toMatchObject({
            status: 409,
        });
        expect(generateStructured).not.toHaveBeenCalled();
    });

    it('keeps the submitted practice technology linked after catalog metadata changes', async () => {
        const topic = await db.questionTopic.upsert({
            where: { key: 'broad.postgres-concurrency' },
            create: {
                key: 'broad.postgres-concurrency',
                name: 'PostgreSQL concurrency',
            },
            update: {},
        });
        await db.question.update({
            where: { id: questionId },
            data: { primaryTopicId: topic.id },
        });
        const attempt = await service.submit(otherUser, await submission());
        const stored = await db.practiceAttempt.findUniqueOrThrow({
            where: { id: attempt.id },
        });
        expect(stored.questionSnapshot).toMatchObject({
            technologyKey: 'postgresql',
        });
        expect(generateStructured.mock.calls[0][0].prompt).not.toContain(
            'technologyKey',
        );
        await db.question.update({
            where: { id: questionId },
            data: {
                primaryTopicId: null,
                content: 'Updated practice question',
            },
        });
        const config = new ConfigService(
            { NODE_ENV: 'development', QUESTION_BANK_DEV_PREVIEW: true },
            { skipProcessEnv: true },
        );
        const project = new SkillProgressService(
            new SkillProgressRepository(
                db,
                new QuestionBankService(db, config),
            ),
        );
        expect((await project.overview(otherUser, 7)).skills).toContainEqual(
            expect.objectContaining({
                kind: 'technology',
                label: 'PostgreSQL',
            }),
        );
    });

    it('projects completed interview competency evidence only for its owner', async () => {
        const storage = {
            originalFilename: 'skill-fixture.pdf',
            mimeType: 'application/pdf',
        };
        const cv = await db.cV.create({
            data: {
                ...storage,
                userId: otherUser,
                name: 'Skill fixture',
                storageKey: randomUUID(),
            },
        });
        const version = await db.cVVersion.create({
            data: {
                ...storage,
                cvId: cv.id,
                versionNumber: 1,
                storageKey: randomUUID(),
            },
        });
        const cvAnalysis = await db.cVAnalysis.create({
            data: { cvId: cv.id, cvVersionId: version.id },
        });
        const jd = await db.jobDescription.create({
            data: {
                userId: otherUser,
                title: 'Backend Engineer',
                content: 'Fixture JD',
            },
        });
        const jdAnalysis = await db.jDAnalysis.create({
            data: { jobDescriptionId: jd.id },
        });
        const project = new SkillProgressService(
            new SkillProgressRepository(
                db,
                new QuestionBankService(
                    db,
                    new ConfigService({ NODE_ENV: 'production' }),
                ),
            ),
        );

        const createEvaluation = async (score: number) => {
            const interview = await db.interview.create({
                data: {
                    userId: otherUser,
                    cvId: cv.id,
                    cvVersionId: version.id,
                    cvAnalysisId: cvAnalysis.id,
                    jobDescriptionId: jd.id,
                    jdAnalysisId: jdAnalysis.id,
                    status: 'COMPLETED',
                    interviewType: 'TECHNICAL',
                    difficulty: 'MEDIUM',
                    durationMinutes: 30,
                    questionCount: 3,
                    focusAreas: [],
                    targetRole: 'Backend Engineer',
                    sourceContextSnapshot: {},
                },
            });
            const plan = await db.interviewPlan.create({
                data: { interviewId: interview.id, version: 1 },
            });
            const session = await db.interviewSession.create({
                data: {
                    interviewId: interview.id,
                    planId: plan.id,
                    completedAt: new Date(),
                },
            });
            const turn = await db.interviewTurn.create({
                data: {
                    sessionId: session.id,
                    runtimeOrder: 1,
                    plannedQuestionKey: 'postgres',
                    rootPlannedQuestionKey: 'postgres',
                    sectionIndex: 0,
                    sectionTitle: 'Databases',
                    questionType: 'TECHNICAL',
                    questionText: 'Explain a PostgreSQL index.',
                    answerText: 'An index supports lookups.',
                    answeredAt: new Date(),
                },
            });
            return db.interviewEvaluation.create({
                data: {
                    interviewId: interview.id,
                    sessionId: session.id,
                    status: 'COMPLETED',
                    completedAt: new Date(),
                    reportData: {
                        schemaVersion: 2,
                        competencies: [
                            {
                                name: 'PostgreSQL',
                                score,
                                coverageStatus: 'SUFFICIENT',
                                confidence: 'HIGH',
                                evidenceTurnIds: [turn.id],
                            },
                            {
                                name: 'Private marker',
                                score: 10,
                                coverageStatus: 'INSUFFICIENT',
                                confidence: 'HIGH',
                                evidenceTurnIds: [randomUUID()],
                            },
                        ],
                        privateMarker: 'must never be serialized',
                    },
                },
            });
        };
        const [first] = await Promise.all([
            createEvaluation(0),
            createEvaluation(8),
        ]);
        const data = await project.overview(otherUser, 7);
        expect(data.activity.current.interviews).toBe(2);
        expect(data.skills).toEqual([
            expect.objectContaining({
                label: 'PostgreSQL',
                kind: 'technology',
                current: { score: 4, count: 2, confidence: 'MEDIUM' },
            }),
        ]);
        expect(
            (await project.overview(user, 7)).activity.current.interviews,
        ).toBe(0);
        await expect(
            project.detail(user, data.skills[0].id, 7, 1),
        ).rejects.toMatchObject({ status: 404 });
        const evidence = await project.detail(
            otherUser,
            data.skills[0].id,
            7,
            1,
        );
        expect(evidence.evidence.map((item) => item.score).sort()).toEqual([
            0, 8,
        ]);
        expect(JSON.stringify(evidence)).not.toContain('privateMarker');
        await db.interviewEvaluation.update({
            where: { id: first.id },
            data: { status: 'FAILED' },
        });
        expect(
            (await project.overview(otherUser, 7)).skills[0].current,
        ).toMatchObject({ count: 1, score: null });
    });

    it('recovers interrupted evaluations through a bounded, explicit retry', async () => {
        const input = await submission();
        generateStructured.mockRejectedValueOnce(new Error('timeout'));
        await service.submit(user, input);
        await db.practiceAttempt.update({
            where: { id: input.attemptId },
            data: {
                status: 'EVALUATING',
                processingAt: new Date(Date.now() - 180_000),
                completedAt: null,
                failureCode: null,
                evaluationAttemptCount: 2,
            },
        });
        expect(await service.detail(user, input.attemptId)).toMatchObject({
            status: 'FAILED',
            canRetry: true,
        });
        generateStructured.mockRejectedValueOnce(new Error('timeout'));
        expect(await service.retry(user, input.attemptId)).toMatchObject({
            status: 'FAILED',
            canRetry: false,
            score: null,
        });
        await expect(
            service.retry(user, input.attemptId),
        ).rejects.toMatchObject({ status: 409 });
        expect(generateStructured).toHaveBeenCalledTimes(2);
    });

    it('enforces live authentication, strict input and production visibility over HTTP', async () => {
        const config = new ConfigService(
            {
                JWT_ACCESS_SECRET: randomUUID(),
                JWT_REFRESH_SECRET: randomUUID(),
                JWT_ACCESS_EXPIRES_IN: '5m',
                JWT_REFRESH_EXPIRES_IN: '10m',
                NODE_ENV: 'production',
                QUESTION_BANK_DEV_PREVIEW: true,
            },
            { skipProcessEnv: true },
        );
        const production = new PracticeService(
            db,
            new QuestionBankService(db, config),
            {
                providerName: 'test',
                modelName: 'test',
                generateStructured,
            },
        );
        const module = await Test.createTestingModule({
            imports: [PassportModule.register({ defaultStrategy: 'jwt' })],
            controllers: [PracticeController, SkillProgressController],
            providers: [
                JwtStrategy,
                AuthService,
                JwtService,
                { provide: ConfigService, useValue: config },
                { provide: PrismaService, useValue: db },
                { provide: MailService, useValue: {} },
                { provide: PracticeService, useValue: production },
                {
                    provide: SkillProgressService,
                    useValue: new SkillProgressService(
                        new SkillProgressRepository(
                            db,
                            new QuestionBankService(db, config),
                        ),
                    ),
                },
            ],
        }).compile();
        const app = module.createNestApplication();
        app.setGlobalPrefix('api/v1');
        app.useGlobalInterceptors(new ResponseInterceptor());
        await app.init();
        try {
            const http = request(app.getHttpServer());
            const endpoint = '/api/v1/practice';
            const skillsEndpoint = '/api/v1/skill-progress';
            await http.get(skillsEndpoint).expect(401);
            await http.get(`${skillsEndpoint}/targets`).expect(401);
            await http.get(`${endpoint}/attempts`).expect(401);
            await http
                .delete(`${endpoint}/attempts`)
                .send({ scope: 'all' })
                .expect(401);
            await http.get(`${endpoint}/stats`).expect(401);
            await http.get(`${endpoint}/round`).expect(401);
            await http.get(`${endpoint}/topic-groups`).expect(401);
            await http.get(`${endpoint}/saved-summary`).expect(401);
            const password = randomUUID();
            const email = 'legacy-fixture@example.test';
            await db.user.update({
                where: { id: user },
                data: {
                    passwordHash: await hashValue(password),
                    emailVerifiedAt: new Date(),
                },
            });
            const { accessToken } = await module
                .get(AuthService)
                .login({ email, password });
            const auth = `Bearer ${accessToken}`;
            const fullRound = await http
                .get(`${endpoint}/round?mode=topic&sort=OLDEST`)
                .set('Authorization', auth)
                .expect(200);
            expect(
                fullRound.body.data.items.map(({ id }: { id: string }) => id),
            ).toEqual(['20000000-0000-4000-8000-000000000002']);
            await http
                .get(`${endpoint}/round?mode=topic&size=5`)
                .set('Authorization', auth)
                .expect(400);
            const technologyRound = await http
                .get(`${endpoint}/round?technologies=react&technologies=vue`)
                .set('Authorization', auth)
                .expect(200);
            expect(technologyRound.body.data.items).toEqual([]);
            await http
                .get(`${endpoint}/round?technologies=unknown`)
                .set('Authorization', auth)
                .expect(400);
            const groupResponse = await http
                .get(`${endpoint}/topic-groups`)
                .set('Authorization', auth)
                .expect(200);
            expect(groupResponse.body.data).toEqual([
                { key: 'other', label: 'Chủ đề khác', count: 1 },
            ]);
            await http
                .get(`${endpoint}/round?difficulty=ADAPTIVE`)
                .set('Authorization', auth)
                .expect(400);
            const { body: round } = await http
                .get(`${endpoint}/round`)
                .set('Authorization', auth)
                .expect(200);
            expect(round).toMatchObject({
                success: true,
                data: {
                    items: [
                        {
                            id: '20000000-0000-4000-8000-000000000002',
                            content: 'Legacy published content',
                            topic: 'Legacy',
                        },
                    ],
                },
            });
            await http
                .get(`${endpoint}/stats?days=8`)
                .set('Authorization', auth)
                .expect(400);
            await http
                .get(`${endpoint}/questions/${questionId}`)
                .set('Authorization', auth)
                .expect(404);
            const input = await submission();
            await http
                .post(`${endpoint}/attempts`)
                .set('Authorization', auth)
                .send({ ...input, answer: '  ' })
                .expect(400);
            await http
                .post(`${endpoint}/attempts`)
                .set('Authorization', auth)
                .send({ ...input, snapshot: {} })
                .expect(400);
            await http
                .post(`${endpoint}/attempts`)
                .set('Authorization', auth)
                .send(input)
                .expect(404);
            const allowed = await http
                .get(`${endpoint}/attempts/${legacyAttempt}`)
                .set('Authorization', auth)
                .expect(200);
            expect(allowed.body).toMatchObject({
                success: true,
                data: { id: legacyAttempt },
            });
            expect(allowed.body.data).not.toHaveProperty('userId');
            expect(generateStructured).not.toHaveBeenCalled();

            const publishedId = '20000000-0000-4000-8000-000000000002';
            await db.practiceAttempt.update({
                where: { id: legacyAttempt },
                data: { createdAt: new Date('2020-01-01T00:00:00.000Z') },
            });
            const { body: questionResponse } = await http
                .get(`${endpoint}/questions/${publishedId}`)
                .set('Authorization', auth)
                .expect(200);
            expect(questionResponse.data).not.toHaveProperty('referenceAnswer');
            const { body: completed } = await http
                .post(`${endpoint}/attempts`)
                .set('Authorization', auth)
                .send({
                    attemptId: randomUUID(),
                    questionId: publishedId,
                    answer: 'A valid answer',
                    contentVersion: questionResponse.data.contentVersion,
                    rubricVersion: questionResponse.data.rubricVersion,
                })
                .expect(200);
            expect(completed.data).toMatchObject({
                questionId: publishedId,
                status: 'COMPLETED',
                score: 8,
            });
            const history = await http
                .get(`${endpoint}/attempts`)
                .set('Authorization', auth)
                .expect(200);
            expect(
                history.body.data.items.map((row: { id: string }) => row.id),
            ).toEqual([completed.data.id, legacyAttempt]);
            const filteredHistory = await http
                .get(`${endpoint}/attempts?days=7&status=COMPLETED`)
                .set('Authorization', auth)
                .expect(200);
            expect(filteredHistory.body.data.pagination.total).toBe(1);
            expect(filteredHistory.body.data.items[0].id).toBe(
                completed.data.id,
            );
            const savedSummary = await http
                .get(`${endpoint}/saved-summary`)
                .set('Authorization', auth)
                .expect(200);
            expect(savedSummary.body.data).toEqual({
                saved: 1,
                practiced: 1,
                averageScore: 8,
            });
            await http
                .get(`${skillsEndpoint}?days=31`)
                .set('Authorization', auth)
                .expect(400);
            await http
                .get(`${skillsEndpoint}?userId=${otherUser}`)
                .set('Authorization', auth)
                .expect(400);
            const targets = await http
                .get(`${skillsEndpoint}/targets`)
                .set('Authorization', auth)
                .expect(200);
            expect(targets.body.data).toEqual([]);
            const overview = await http
                .get(skillsEndpoint)
                .set('Authorization', auth)
                .expect(200);
            const skill = overview.body.data.skills[0];
            expect(skill).toMatchObject({
                kind: 'topic',
                current: { score: null, count: 1, confidence: 'INSUFFICIENT' },
            });
            const detail = await http
                .get(`${skillsEndpoint}/${skill.id}`)
                .set('Authorization', auth)
                .expect(200);
            expect(detail.body.data.evidence).toEqual([
                expect.objectContaining({
                    source: 'PRACTICE',
                    sourceId: completed.data.id,
                    score: 8,
                }),
            ]);
            expect(detail.body.data.evidence[0]).not.toHaveProperty(
                'questionSnapshot',
            );
            const catalog = new QuestionBankService(
                db,
                new ConfigService({ NODE_ENV: 'production' }),
            );
            const practicedBookmarks = Object.assign(
                new ListQuestionsQueryDto(),
                {
                    practiced: true,
                },
            );
            await expect(
                catalog.listBookmarks(user, practicedBookmarks),
            ).resolves.toMatchObject({
                items: [
                    {
                        question: { id: publishedId },
                        practice: { practiced: true, latestScore: 8 },
                    },
                ],
                pagination: { total: 1 },
            });
            await http
                .get(`${endpoint}/round?size=2`)
                .set('Authorization', auth)
                .expect(400);
            const { body: stats } = await http
                .get(`${endpoint}/stats?days=7`)
                .set('Authorization', auth)
                .expect(200);
            expect(stats).toMatchObject({
                success: true,
                data: {
                    current: { attempts: 1, averageScore: 8, questions: 1 },
                    previous: { attempts: 0, averageScore: null, questions: 0 },
                },
            });
            expect(stats.data.daily).toHaveLength(7);
            expect(
                stats.data.daily.filter(
                    (day: { averageScore: number | null }) =>
                        day.averageScore !== null,
                ),
            ).toEqual([
                {
                    date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
                    averageScore: 8,
                },
            ]);
            expect(generateStructured).toHaveBeenCalledTimes(1);
            await http
                .delete(`${endpoint}/attempts`)
                .set('Authorization', auth)
                .send({ scope: 'all', userId: otherUser })
                .expect(400);
            await http
                .delete(`${endpoint}/attempts`)
                .set('Authorization', auth)
                .send({ scope: 'selected', ids: [] })
                .expect(400);
            const foreignAttempt = await db.practiceAttempt.create({
                data: { userId: otherUser, questionId: publishedId },
            });
            const removed = await http
                .delete(`${endpoint}/attempts`)
                .set('Authorization', auth)
                .send({
                    scope: 'selected',
                    ids: [completed.data.id, foreignAttempt.id],
                })
                .expect(200);
            expect(removed.body.data).toEqual({ deleted: 1 });
            await http
                .get(`${endpoint}/attempts/${completed.data.id}`)
                .set('Authorization', auth)
                .expect(404);
            await http
                .post(`${endpoint}/attempts/${completed.data.id}/retry`)
                .set('Authorization', auth)
                .expect(404);
            await http
                .post(`${endpoint}/attempts`)
                .set('Authorization', auth)
                .send({
                    attemptId: completed.data.id,
                    questionId: publishedId,
                    answer: 'A valid answer',
                    contentVersion: questionResponse.data.contentVersion,
                    rubricVersion: questionResponse.data.rubricVersion,
                })
                .expect(409);
            expect(generateStructured).toHaveBeenCalledTimes(1);
            const afterDelete = await http
                .get(`${endpoint}/saved-summary`)
                .set('Authorization', auth)
                .expect(200);
            expect(afterDelete.body.data).toEqual({
                saved: 1,
                practiced: 0,
                averageScore: null,
            });
            await http
                .get(`${skillsEndpoint}/${skill.id}`)
                .set('Authorization', auth)
                .expect(404);
            await expect(
                catalog.listBookmarks(user, practicedBookmarks),
            ).resolves.toMatchObject({
                items: [],
                pagination: { total: 0 },
            });
            await expect(
                catalog.listBookmarks(user, new ListQuestionsQueryDto()),
            ).resolves.toMatchObject({
                items: [
                    {
                        question: { id: publishedId },
                        practice: { practiced: false, latestScore: null },
                    },
                ],
            });
            const remainingOwned = await db.practiceAttempt.count({
                where: { userId: user, deletedAt: null },
            });
            expect(remainingOwned).toBeGreaterThan(0);
            const removedAll = await http
                .delete(`${endpoint}/attempts`)
                .set('Authorization', auth)
                .send({ scope: 'all' })
                .expect(200);
            expect(removedAll.body.data).toEqual({ deleted: remainingOwned });
            expect(
                await db.practiceAttempt.count({
                    where: { userId: user, deletedAt: null },
                }),
            ).toBe(0);
            const emptyHistory = await http
                .get(`${endpoint}/attempts`)
                .set('Authorization', auth)
                .expect(200);
            expect(emptyHistory.body.data.pagination.total).toBe(0);
            const emptyStats = await http
                .get(`${endpoint}/stats?days=7`)
                .set('Authorization', auth)
                .expect(200);
            expect(emptyStats.body.data.current).toEqual({
                attempts: 0,
                averageScore: null,
                questions: 0,
            });
            expect(
                await db.practiceAttempt.findUniqueOrThrow({
                    where: { id: foreignAttempt.id },
                    select: { deletedAt: true },
                }),
            ).toEqual({ deletedAt: null });
        } finally {
            await app.close();
        }
    });

    it('aggregates all supported periods and drops soft-deleted scores', async () => {
        const learner = await db.user.create({
            data: {
                email: 'practice-periods@example.test',
                passwordHash: 'test',
                fullName: 'Periods',
            },
        });
        const older = await service.submit(learner.id, await submission());
        await db.practiceAttempt.update({
            where: { id: older.id },
            data: { createdAt: new Date(Date.now() - 10 * 86_400_000) },
        });
        generateStructured.mockResolvedValueOnce({
            data: { ...score, score: 0 },
            modelName: 'test',
        });
        const recent = await service.submit(learner.id, await submission());
        // Compare absolute instants even when the server defaults to UTC+7.
        const [timing] = await db.$queryRaw<{ sameInstant: boolean }[]>`
            SELECT abs(extract(epoch FROM created_at - CURRENT_TIMESTAMP)) < 60 AS "sameInstant"
            FROM practice_attempts WHERE id = ${recent.id}::uuid
        `;
        expect(timing.sameInstant).toBe(true);

        const week = await service.stats(learner.id, { days: 7 });
        expect(week.current).toEqual({
            attempts: 1,
            questions: 1,
            averageScore: 0,
        });
        expect(week.previous).toEqual({
            attempts: 1,
            questions: 1,
            averageScore: 8,
        });
        expect(week.daily.at(-1)?.averageScore).toBe(0);
        for (const days of [30, 90] as const) {
            const period = await service.stats(learner.id, { days });
            expect(period.current).toEqual({
                attempts: 2,
                questions: 1,
                averageScore: 4,
            });
            expect(period.previous).toEqual({
                attempts: 0,
                questions: 0,
                averageScore: null,
            });
            expect(period.daily).toHaveLength(days);
        }

        await service.deleteAttempts(learner.id, {
            scope: 'selected',
            ids: [recent.id],
        });
        const after = await service.stats(learner.id, { days: 7 });
        expect(after.current).toEqual({
            attempts: 0,
            questions: 0,
            averageScore: null,
        });
        expect(
            after.daily.every(({ averageScore }) => averageScore === null),
        ).toBe(true);
    });
});
