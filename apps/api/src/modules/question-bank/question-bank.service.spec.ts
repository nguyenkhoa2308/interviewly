import { jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import {
    Difficulty,
    ExperienceLevel,
    QuestionCategory,
    QuestionPublicationStatus,
} from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
    CatalogQuestionDifficulty,
    ListQuestionsQueryDto,
    QuestionListSort,
} from './dto/list-questions-query.dto';
import { QuestionBankService } from './question-bank.service';

const USER_ID = '00000000-0000-4000-8000-000000000001';
const OTHER_USER_ID = '00000000-0000-4000-8000-000000000002';
const QUESTION_ID = '00000000-0000-4000-8000-000000000003';
const BOOKMARK_ID = '00000000-0000-4000-8000-000000000004';
const NOW = new Date('2026-11-14T03:00:00.000Z');
const REFERENCE_ANSWER =
    'Event loop điều phối call stack, microtask queue và task queue.';

const questionRow = {
    id: QUESTION_ID,
    content: 'Giải thích JavaScript event loop.',
    context: null,
    category: QuestionCategory.TECHNICAL,
    topic: 'JavaScript',
    difficulty: Difficulty.MEDIUM,
    targetRole: 'Frontend Developer',
    experienceLevel: ExperienceLevel.MIDDLE,
    createdAt: NOW,
    updatedAt: NOW,
    referenceAnswer: REFERENCE_ANSWER,
};

describe('QuestionBankService', () => {
    const prisma = {
        $transaction: jest.fn(),
        $queryRaw: jest.fn(),
        question: {
            findMany: jest.fn(),
            findFirst: jest.fn(),
            findUnique: jest.fn(),
            count: jest.fn(),
            groupBy: jest.fn(),
            updateMany: jest.fn(),
        },
        questionBookmark: {
            findMany: jest.fn(),
            count: jest.fn(),
            upsert: jest.fn(),
            deleteMany: jest.fn(),
        },
        questionTopic: {
            findMany: jest.fn(),
        },
    };
    const config = { get: jest.fn() };
    let service: QuestionBankService;

    beforeEach(() => {
        jest.clearAllMocks();
        prisma.$transaction.mockImplementation(
            async (input: unknown[] | ((client: typeof prisma) => unknown)) =>
                typeof input === 'function'
                    ? input(prisma)
                    : Promise.all(input),
        );
        prisma.question.findMany.mockResolvedValue([]);
        prisma.$queryRaw.mockResolvedValue([{ id: QUESTION_ID }]);
        prisma.question.findFirst.mockResolvedValue(null);
        prisma.question.findUnique.mockResolvedValue(null);
        prisma.question.count.mockResolvedValue(0);
        prisma.question.groupBy.mockResolvedValue([]);
        prisma.question.updateMany.mockResolvedValue({ count: 0 });
        prisma.questionBookmark.findMany.mockResolvedValue([]);
        prisma.questionBookmark.count.mockResolvedValue(0);
        prisma.questionBookmark.deleteMany.mockResolvedValue({ count: 0 });
        prisma.questionTopic.findMany.mockResolvedValue([]);
        config.get.mockImplementation((key: string) =>
            key === 'NODE_ENV' ? 'development' : false,
        );
        service = new QuestionBankService(
            prisma as unknown as PrismaService,
            config as unknown as ConfigService,
        );
    });

    it.each([
        ['development', true, true],
        ['development', false, false],
        ['production', true, false],
        ['test', true, false],
    ] as const)(
        'applies the visibility policy in %s with preview=%s',
        async (nodeEnv, previewFlag, exposesDraft) => {
            config.get.mockImplementation((key: string) =>
                key === 'NODE_ENV' ? nodeEnv : previewFlag,
            );

            await service.list(USER_ID, new ListQuestionsQueryDto());

            const visibility = exposesDraft
                ? {
                      in: [
                          QuestionPublicationStatus.DRAFT,
                          QuestionPublicationStatus.PUBLISHED,
                      ],
                  }
                : QuestionPublicationStatus.PUBLISHED;
            expect(prisma.question.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: expect.objectContaining({
                        publicationStatus: visibility,
                    }),
                }),
            );
            expect(prisma.question.count).toHaveBeenCalledWith({
                where: expect.objectContaining({
                    publicationStatus: visibility,
                }),
            });
        },
    );

    it('lists only published questions with filters, pagination and deterministic sorting', async () => {
        prisma.question.findMany.mockResolvedValue([
            { ...questionRow, bookmarks: [{ id: BOOKMARK_ID }] },
        ]);
        prisma.question.count.mockResolvedValue(1);
        const query = Object.assign(new ListQuestionsQueryDto(), {
            search: 'event loop',
            category: QuestionCategory.TECHNICAL,
            topic: 'JavaScript',
            difficulty: CatalogQuestionDifficulty.MEDIUM,
            targetRole: 'Frontend',
            experienceLevel: ExperienceLevel.MIDDLE,
            sort: QuestionListSort.TOPIC_ASC,
            page: 2,
            limit: 5,
        });

        const result = await service.list(USER_ID, query);

        expect(prisma.question.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: expect.objectContaining({
                    publicationStatus: QuestionPublicationStatus.PUBLISHED,
                    category: QuestionCategory.TECHNICAL,
                    difficulty: Difficulty.MEDIUM,
                    experienceLevel: ExperienceLevel.MIDDLE,
                    topic: { equals: 'JavaScript', mode: 'insensitive' },
                    targetRole: {
                        contains: 'Frontend',
                        mode: 'insensitive',
                    },
                    OR: expect.arrayContaining([
                        {
                            content: {
                                contains: 'event loop',
                                mode: 'insensitive',
                            },
                        },
                    ]),
                }),
                orderBy: [
                    { topic: 'asc' },
                    { createdAt: 'desc' },
                    { id: 'desc' },
                ],
                skip: 5,
                take: 5,
            }),
        );
        const listSelection = prisma.question.findMany.mock.calls[0]?.[0]
            ?.select as Record<string, unknown>;
        expect(listSelection).not.toHaveProperty('referenceAnswer');
        expect(listSelection).not.toHaveProperty('explanation');
        expect(listSelection).not.toHaveProperty('evaluationRubric');
        expect(result.items[0]).toEqual(
            expect.objectContaining({
                id: QUESTION_ID,
                isBookmarked: true,
            }),
        );
        expect(result.items[0]).not.toHaveProperty('publicationStatus');
        expect(result.items[0]).not.toHaveProperty('referenceAnswer');
        expect(result.items[0]).not.toHaveProperty('explanation');
        expect(result.items[0]).not.toHaveProperty('evaluationRubric');
        expect(result.items[0]).not.toHaveProperty('reviewStatus');
        expect(result.pagination).toEqual({
            page: 2,
            limit: 5,
            total: 1,
            totalPages: 1,
        });
    });

    it('supports catalog-wide multi-value filters', async () => {
        const query = Object.assign(new ListQuestionsQueryDto(), {
            technologies: ['react', 'postgresql'],
            topics: ['React rendering', 'Database indexes'],
            targetRoles: ['Frontend Developer', 'Backend Developer'],
            experienceLevels: [ExperienceLevel.JUNIOR, ExperienceLevel.SENIOR],
        });

        await service.list(USER_ID, query);

        expect(prisma.question.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: expect.objectContaining({
                    AND: [
                        {
                            OR: [
                                {
                                    OR: [
                                        {
                                            primaryTopic: {
                                                key: {
                                                    in: [
                                                        'database.postgresql',
                                                        'broad.postgres-concurrency',
                                                    ],
                                                },
                                            },
                                        },
                                    ],
                                },
                                {
                                    OR: [
                                        {
                                            primaryTopic: {
                                                key: {
                                                    in: [
                                                        'react.core',
                                                        'broad.react-state',
                                                    ],
                                                },
                                            },
                                        },
                                    ],
                                },
                            ],
                        },
                    ],
                    topic: { in: ['React rendering', 'Database indexes'] },
                    targetRole: {
                        in: ['Frontend Developer', 'Backend Developer'],
                    },
                    experienceLevel: {
                        in: [ExperienceLevel.JUNIOR, ExperienceLevel.SENIOR],
                    },
                }),
            }),
        );
    });

    it('returns filter options from the complete visible catalog', async () => {
        prisma.question.count.mockImplementation(({ where }) =>
            Promise.resolve(
                JSON.stringify(where).includes('react.core') ? 2 : 0,
            ),
        );
        prisma.question.findMany
            .mockResolvedValueOnce([{ topic: 'React rendering' }])
            .mockResolvedValueOnce([{ targetRole: 'Frontend Developer' }]);

        await expect(service.filterOptions()).resolves.toEqual({
            technologies: [{ value: 'react', label: 'React' }],
            topics: [{ value: 'React rendering', label: 'React rendering' }],
            targetRoles: [
                {
                    value: 'Frontend Developer',
                    label: 'Frontend Developer',
                },
            ],
        });
        expect(prisma.question.count).toHaveBeenCalledWith(
            expect.objectContaining({
                where: expect.objectContaining({
                    publicationStatus: QuestionPublicationStatus.PUBLISHED,
                }),
            }),
        );
    });

    it('filters bookmark status using only the authenticated user ownership', async () => {
        prisma.question.findMany.mockResolvedValue([]);
        prisma.question.count.mockResolvedValue(0);

        await service.list(
            USER_ID,
            Object.assign(new ListQuestionsQueryDto(), { bookmarked: true }),
        );

        expect(prisma.question.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: expect.objectContaining({
                    bookmarks: { some: { userId: USER_ID } },
                }),
            }),
        );
        expect(prisma.question.count).toHaveBeenCalledWith({
            where: expect.objectContaining({
                bookmarks: { some: { userId: USER_ID } },
            }),
        });

        await service.list(
            USER_ID,
            Object.assign(new ListQuestionsQueryDto(), { bookmarked: false }),
        );

        expect(prisma.question.findMany).toHaveBeenLastCalledWith(
            expect.objectContaining({
                where: expect.objectContaining({
                    bookmarks: { none: { userId: USER_ID } },
                }),
            }),
        );
    });

    it('retrieves published detail and hides missing, draft or archived questions', async () => {
        prisma.question.findFirst.mockResolvedValueOnce({
            ...questionRow,
            primaryTopic: { key: 'database.postgresql' },
            externalKey: 'fixture.postgres',
            bookmarks: [],
        });

        const result = await service.detail(USER_ID, QUESTION_ID);

        expect(result).toEqual(
            expect.objectContaining({
                id: QUESTION_ID,
                referenceAnswer: REFERENCE_ANSWER,
                technologies: ['PostgreSQL'],
                isBookmarked: false,
            }),
        );
        expect(result).not.toHaveProperty('explanation');
        expect(result).not.toHaveProperty('evaluationRubric');
        expect(result).not.toHaveProperty('keyPoints');
        expect(result).not.toHaveProperty('sources');
        expect(result).not.toHaveProperty('reviewStatus');
        expect(result).not.toHaveProperty('publicationStatus');
        expect(result).not.toHaveProperty('externalKey');
        expect(result).not.toHaveProperty('primaryTopic');
        expect(prisma.question.findFirst).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    id: QUESTION_ID,
                    publicationStatus: QuestionPublicationStatus.PUBLISHED,
                },
                select: expect.objectContaining({
                    referenceAnswer: true,
                    bookmarks: expect.any(Object),
                }),
            }),
        );
        const detailSelection = prisma.question.findFirst.mock.calls[0]?.[0]
            ?.select as Record<string, unknown>;
        expect(detailSelection).not.toHaveProperty('explanation');
        expect(detailSelection).not.toHaveProperty('evaluationRubric');
        expect(detailSelection).not.toHaveProperty('keyPoints');
        expect(detailSelection).not.toHaveProperty('sources');

        await expect(
            service.detail(USER_ID, QUESTION_ID),
        ).rejects.toMatchObject({
            status: 404,
        });
    });

    it('returns a null reference answer without fabricating a placeholder', async () => {
        prisma.question.findFirst.mockResolvedValueOnce({
            ...questionRow,
            referenceAnswer: null,
            bookmarks: [],
        });

        await expect(service.detail(USER_ID, QUESTION_ID)).resolves.toEqual(
            expect.objectContaining({ referenceAnswer: null }),
        );
    });

    it('returns authenticated catalog totals and featured role counts with the shared visibility policy', async () => {
        prisma.question.count.mockResolvedValue(80);
        prisma.questionBookmark.count.mockResolvedValue(12);
        prisma.question.groupBy.mockResolvedValue([
            {
                targetRole: 'Backend Developer',
                _count: { _all: 20 },
            },
            {
                targetRole: 'Frontend Developer',
                _count: { _all: 18 },
            },
        ]);

        await expect(service.summary(USER_ID)).resolves.toEqual({
            totalQuestions: 80,
            bookmarkedQuestions: 12,
            featuredCategories: [
                {
                    key: 'Backend Developer',
                    label: 'Backend Developer',
                    count: 20,
                },
                {
                    key: 'Frontend Developer',
                    label: 'Frontend Developer',
                    count: 18,
                },
            ],
        });
        expect(prisma.questionBookmark.count).toHaveBeenCalledWith({
            where: {
                userId: USER_ID,
                question: expect.any(Object),
            },
        });
    });

    it('returns a random visible question without exposing internal catalog fields', async () => {
        prisma.question.count.mockResolvedValue(1);
        prisma.question.findFirst.mockResolvedValue({
            ...questionRow,
            bookmarks: [],
        });

        await expect(service.random(USER_ID)).resolves.toMatchObject({
            id: QUESTION_ID,
            referenceAnswer: REFERENCE_ANSWER,
            isBookmarked: false,
        });
        expect(prisma.question.findFirst).toHaveBeenCalledWith(
            expect.objectContaining({
                skip: 0,
                orderBy: { id: 'asc' },
            }),
        );
    });

    it.each(['production', 'test'] as const)(
        'keeps draft detail hidden in %s even when preview is enabled',
        async (nodeEnv) => {
            config.get.mockImplementation((key: string) =>
                key === 'NODE_ENV' ? nodeEnv : true,
            );

            await expect(
                service.detail(USER_ID, QUESTION_ID),
            ).rejects.toMatchObject({ status: 404 });
            expect(prisma.question.findFirst).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: {
                        id: QUESTION_ID,
                        publicationStatus: QuestionPublicationStatus.PUBLISHED,
                    },
                }),
            );
        },
    );

    it('keeps archived detail hidden during development preview', async () => {
        config.get.mockImplementation((key: string) =>
            key === 'NODE_ENV' ? 'development' : true,
        );

        await expect(
            service.detail(USER_ID, QUESTION_ID),
        ).rejects.toMatchObject({ status: 404 });
        expect(prisma.question.findFirst).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    id: QUESTION_ID,
                    publicationStatus: {
                        in: [
                            QuestionPublicationStatus.DRAFT,
                            QuestionPublicationStatus.PUBLISHED,
                        ],
                    },
                },
            }),
        );
    });

    it('uses the development preview policy for detail and bookmark eligibility', async () => {
        config.get.mockImplementation((key: string) =>
            key === 'NODE_ENV' ? 'development' : true,
        );
        prisma.question.findFirst
            .mockResolvedValueOnce({ ...questionRow, bookmarks: [] })
            .mockResolvedValueOnce({ id: QUESTION_ID });
        prisma.questionBookmark.upsert.mockResolvedValue({
            id: BOOKMARK_ID,
            questionId: QUESTION_ID,
            createdAt: NOW,
        });

        await service.detail(USER_ID, QUESTION_ID);
        await service.bookmark(USER_ID, QUESTION_ID);

        const previewVisibility = {
            in: [
                QuestionPublicationStatus.DRAFT,
                QuestionPublicationStatus.PUBLISHED,
            ],
        };
        expect(prisma.question.findFirst).toHaveBeenNthCalledWith(
            1,
            expect.objectContaining({
                where: {
                    id: QUESTION_ID,
                    publicationStatus: previewVisibility,
                },
            }),
        );
        expect(prisma.question.findFirst).toHaveBeenNthCalledWith(2, {
            where: {
                id: QUESTION_ID,
                publicationStatus: previewVisibility,
            },
            select: { id: true },
        });
    });

    it('excludes archived questions from development preview and bookmarked results', async () => {
        config.get.mockImplementation((key: string) =>
            key === 'NODE_ENV' ? 'development' : true,
        );

        await service.listBookmarks(USER_ID, new ListQuestionsQueryDto());

        expect(prisma.questionBookmark.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    userId: USER_ID,
                    question: expect.objectContaining({
                        publicationStatus: {
                            in: [
                                QuestionPublicationStatus.DRAFT,
                                QuestionPublicationStatus.PUBLISHED,
                            ],
                        },
                    }),
                },
            }),
        );
        const bookmarkedQuestionSelection = prisma.questionBookmark.findMany
            .mock.calls[0]?.[0]?.select?.question?.select as Record<
            string,
            unknown
        >;
        expect(bookmarkedQuestionSelection).not.toHaveProperty(
            'referenceAnswer',
        );
        expect(prisma.questionBookmark.count).toHaveBeenCalledWith({
            where: expect.objectContaining({
                question: expect.objectContaining({
                    publicationStatus: {
                        in: [
                            QuestionPublicationStatus.DRAFT,
                            QuestionPublicationStatus.PUBLISHED,
                        ],
                    },
                }),
            }),
        });
    });

    it('uses a compound-key upsert for idempotent and concurrent bookmarks', async () => {
        const bookmark = {
            id: BOOKMARK_ID,
            questionId: QUESTION_ID,
            createdAt: NOW,
        };
        prisma.question.findFirst.mockResolvedValue({ id: QUESTION_ID });
        prisma.questionBookmark.upsert.mockResolvedValue(bookmark);

        const [first, second] = await Promise.all([
            service.bookmark(USER_ID, QUESTION_ID),
            service.bookmark(USER_ID, QUESTION_ID),
        ]);

        expect(first).toEqual(second);
        expect(prisma.questionBookmark.upsert).toHaveBeenCalledTimes(2);
        expect(prisma.questionBookmark.upsert).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    userId_questionId: {
                        userId: USER_ID,
                        questionId: QUESTION_ID,
                    },
                },
                create: { userId: USER_ID, questionId: QUESTION_ID },
                update: {},
            }),
        );
    });

    it('refuses to newly bookmark an unpublished question', async () => {
        await expect(
            service.bookmark(USER_ID, QUESTION_ID),
        ).rejects.toMatchObject({
            status: 404,
        });
        expect(prisma.questionBookmark.upsert).not.toHaveBeenCalled();
    });

    it('removes bookmarks idempotently and only for the authenticated owner', async () => {
        await expect(service.unbookmark(USER_ID, QUESTION_ID)).resolves.toEqual(
            {
                questionId: QUESTION_ID,
                bookmarked: false,
            },
        );
        await service.unbookmark(USER_ID, QUESTION_ID);

        expect(prisma.questionBookmark.deleteMany).toHaveBeenCalledTimes(2);
        expect(prisma.questionBookmark.deleteMany).toHaveBeenCalledWith({
            where: { userId: USER_ID, questionId: QUESTION_ID },
        });
        expect(prisma.questionBookmark.deleteMany).not.toHaveBeenCalledWith(
            expect.objectContaining({
                where: expect.objectContaining({ userId: OTHER_USER_ID }),
            }),
        );
    });

    it('lists only the current user bookmarks whose questions remain published', async () => {
        prisma.questionBookmark.findMany.mockResolvedValue([
            {
                id: BOOKMARK_ID,
                createdAt: NOW,
                question: { ...questionRow, practiceAttempts: [] },
            },
        ]);
        prisma.questionBookmark.count.mockResolvedValue(1);

        const result = await service.listBookmarks(
            USER_ID,
            new ListQuestionsQueryDto(),
        );

        expect(prisma.questionBookmark.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    userId: USER_ID,
                    question: {
                        publicationStatus: QuestionPublicationStatus.PUBLISHED,
                    },
                },
                orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
                select: expect.objectContaining({
                    question: {
                        select: expect.objectContaining({
                            practiceAttempts: expect.objectContaining({
                                where: {
                                    userId: USER_ID,
                                    deletedAt: null,
                                    submittedAt: { not: null },
                                },
                                take: 1,
                            }),
                        }),
                    },
                }),
            }),
        );
        expect(result.items[0]).toEqual(
            expect.objectContaining({
                bookmarkId: BOOKMARK_ID,
                practice: { practiced: false, latestScore: null },
                question: expect.objectContaining({
                    id: QUESTION_ID,
                    isBookmarked: true,
                }),
            }),
        );
        expect(result.items[0].question).not.toHaveProperty('referenceAnswer');
    });

    it('does not swallow unexpected bookmark persistence errors', async () => {
        prisma.question.findFirst.mockResolvedValue({ id: QUESTION_ID });
        prisma.questionBookmark.upsert.mockRejectedValue(
            new Error('database unavailable'),
        );

        await expect(service.bookmark(USER_ID, QUESTION_ID)).rejects.toThrow(
            'database unavailable',
        );
    });
});
