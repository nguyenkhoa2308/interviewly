import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
    Difficulty,
    Prisma,
    QuestionPublicationStatus,
} from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { questionTechnologies } from './question-technology-facets';
import {
    practiceTopicGroupWhere,
    type PracticeTopicGroup,
} from './practice-topic-groups';
import {
    bookmarkedQuestionSchema,
    publicQuestionDetailSchema,
    publicQuestionSchema,
    questionFilterOptionsSchema,
    questionBankSummarySchema,
    questionBookmarkDomainSchema,
} from './contracts/question-practice.contract';
import {
    type ListQuestionsQueryDto,
    QuestionListSort,
} from './dto/list-questions-query.dto';

const questionSelect = {
    id: true,
    content: true,
    context: true,
    category: true,
    topic: true,
    difficulty: true,
    targetRole: true,
    experienceLevel: true,
    createdAt: true,
    updatedAt: true,
} satisfies Prisma.QuestionSelect;

const questionDetailSelect = {
    ...questionSelect,
    referenceAnswer: true,
    externalKey: true,
    primaryTopic: { select: { key: true } },
} satisfies Prisma.QuestionSelect;

function serializeQuestionDetail(
    question: Prisma.QuestionGetPayload<{
        select: typeof questionDetailSelect;
    }> & {
        bookmarks: { id: string }[];
    },
) {
    return publicQuestionDetailSchema.parse({
        ...serializeQuestion(question),
        referenceAnswer: question.referenceAnswer,
        isBookmarked: question.bookmarks.length > 0,
        technologies: questionTechnologies
            .filter(
                ({ topicKeys, questionKeys }) =>
                    (question.primaryTopic &&
                        topicKeys.includes(question.primaryTopic.key)) ||
                    (question.externalKey &&
                        questionKeys.includes(question.externalKey)),
            )
            .map(({ label }) => label),
    });
}

@Injectable()
export class QuestionBankService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly config: ConfigService,
    ) {}

    async list(userId: string, query: ListQuestionsQueryDto) {
        const where = this.questionWhere(query, userId);
        const [items, total] = await this.prisma.$transaction([
            this.prisma.question.findMany({
                where,
                orderBy: questionOrderBy(query.sort),
                skip: (query.page - 1) * query.limit,
                take: query.limit,
                select: {
                    ...questionSelect,
                    bookmarks: {
                        where: { userId },
                        select: { id: true },
                        take: 1,
                    },
                },
            }),
            this.prisma.question.count({ where }),
        ]);

        return {
            items: items.map((item) =>
                publicQuestionSchema.parse({
                    ...serializeQuestion(item),
                    isBookmarked: item.bookmarks.length > 0,
                }),
            ),
            pagination: pagination(query.page, query.limit, total),
        };
    }

    async detail(userId: string, questionId: string) {
        const question = await this.prisma.question.findFirst({
            where: {
                id: questionId,
                ...this.questionVisibilityWhere(),
            },
            select: {
                ...questionDetailSelect,
                bookmarks: {
                    where: { userId },
                    select: { id: true },
                    take: 1,
                },
            },
        });

        if (!question) this.notFound();

        return serializeQuestionDetail(question);
    }

    async summary(userId: string) {
        const visibility = this.questionVisibilityWhere();
        const [totalQuestions, bookmarkedQuestions, featuredRoles] =
            await this.prisma.$transaction([
                this.prisma.question.count({ where: visibility }),
                this.prisma.questionBookmark.count({
                    where: { userId, question: visibility },
                }),
                this.prisma.question.groupBy({
                    by: ['targetRole'],
                    where: visibility,
                    _count: { _all: true },
                    orderBy: [
                        { _count: { targetRole: 'desc' } },
                        { targetRole: 'asc' },
                    ],
                    take: 5,
                }),
            ]);

        return questionBankSummarySchema.parse({
            totalQuestions,
            bookmarkedQuestions,
            featuredCategories: featuredRoles.map((role) => ({
                key: role.targetRole,
                label: role.targetRole,
                count: role._count._all,
            })),
        });
    }

    async filterOptions(topicGroup?: PracticeTopicGroup) {
        const scope = {
            ...this.questionVisibilityWhere(),
            ...(topicGroup ? practiceTopicGroupWhere(topicGroup) : {}),
        };
        const [topics, targetRoles, ...technologyCounts] =
            await this.prisma.$transaction([
                this.prisma.question.findMany({
                    where: scope,
                    distinct: ['topic'],
                    orderBy: { topic: 'asc' },
                    select: { topic: true },
                }),
                this.prisma.question.findMany({
                    where: scope,
                    distinct: ['targetRole'],
                    orderBy: { targetRole: 'asc' },
                    select: { targetRole: true },
                }),
                ...questionTechnologies.map(({ where }) =>
                    this.prisma.question.count({
                        where: { ...scope, AND: [where] },
                    }),
                ),
            ]);

        return questionFilterOptionsSchema.parse({
            technologies: questionTechnologies
                .filter((_, index) => technologyCounts[index] > 0)
                .map(({ value, label }) => ({ value, label })),
            topics: topics.map((item) => ({
                value: item.topic,
                label: item.topic,
            })),
            targetRoles: targetRoles.map((item) => ({
                value: item.targetRole,
                label: item.targetRole,
            })),
        });
    }

    async random(userId: string) {
        const where = this.questionVisibilityWhere();
        const total = await this.prisma.question.count({ where });
        if (total === 0) this.notFound();

        const question = await this.prisma.question.findFirst({
            where,
            skip: Math.floor(Math.random() * total),
            orderBy: { id: 'asc' },
            select: {
                ...questionDetailSelect,
                bookmarks: {
                    where: { userId },
                    select: { id: true },
                    take: 1,
                },
            },
        });
        if (!question) this.notFound();

        return serializeQuestionDetail(question);
    }

    async bookmark(userId: string, questionId: string) {
        const question = await this.prisma.question.findFirst({
            where: {
                id: questionId,
                ...this.questionVisibilityWhere(),
            },
            select: { id: true },
        });
        if (!question) this.notFound();

        const bookmark = await this.prisma.questionBookmark.upsert({
            where: { userId_questionId: { userId, questionId } },
            create: { userId, questionId },
            update: {},
            select: { id: true, questionId: true, createdAt: true },
        });

        return questionBookmarkDomainSchema.parse({
            ...bookmark,
            createdAt: bookmark.createdAt.toISOString(),
        });
    }

    async unbookmark(userId: string, questionId: string) {
        await this.prisma.questionBookmark.deleteMany({
            where: { userId, questionId },
        });
        return { questionId, bookmarked: false as const };
    }

    async listBookmarks(userId: string, query: ListQuestionsQueryDto) {
        const where: Prisma.QuestionBookmarkWhereInput = {
            userId,
            question: this.questionWhere(query, userId),
        };
        const [items, total] = await this.prisma.$transaction([
            this.prisma.questionBookmark.findMany({
                where,
                orderBy: bookmarkOrderBy(query.sort),
                skip: (query.page - 1) * query.limit,
                take: query.limit,
                select: {
                    id: true,
                    createdAt: true,
                    question: {
                        select: {
                            ...questionSelect,
                            practiceAttempts: {
                                where: {
                                    userId,
                                    deletedAt: null,
                                    submittedAt: { not: null },
                                },
                                orderBy: [
                                    { submittedAt: 'desc' },
                                    { id: 'desc' },
                                ],
                                take: 1,
                                select: { status: true, score: true },
                            },
                        },
                    },
                },
            }),
            this.prisma.questionBookmark.count({ where }),
        ]);

        return {
            items: items.map((item) => {
                const attempt = item.question.practiceAttempts[0];
                return bookmarkedQuestionSchema.parse({
                    bookmarkId: item.id,
                    bookmarkedAt: item.createdAt.toISOString(),
                    practice: {
                        practiced: Boolean(attempt),
                        latestScore:
                            attempt?.status === 'COMPLETED'
                                ? (attempt.score?.toNumber() ?? null)
                                : null,
                    },
                    question: {
                        ...serializeQuestion(item.question),
                        isBookmarked: true,
                    },
                });
            }),
            pagination: pagination(query.page, query.limit, total),
        };
    }

    practiceTopicQuestions(
        userId: string,
        filters: Pick<
            ListQuestionsQueryDto,
            | 'topic'
            | 'topicGroup'
            | 'technologies'
            | 'difficulty'
            | 'practiced'
            | 'search'
        >,
        sort = QuestionListSort.NEWEST,
    ) {
        return this.prisma.question.findMany({
            where: this.questionWhere(filters, userId),
            orderBy: questionOrderBy(sort),
            select: { id: true, content: true, topic: true },
        });
    }

    private questionWhere(
        query: Omit<ListQuestionsQueryDto, 'page' | 'limit' | 'sort'>,
        userId?: string,
    ): Prisma.QuestionWhereInput {
        const search = query.search?.trim();
        return {
            ...this.questionVisibilityWhere(),
            ...(query.topicGroup
                ? practiceTopicGroupWhere(query.topicGroup)
                : {}),
            ...(query.category ? { category: query.category } : {}),
            ...(query.difficulty
                ? { difficulty: query.difficulty as Difficulty }
                : {}),
            ...(query.experienceLevel
                ? { experienceLevel: query.experienceLevel }
                : {}),
            ...(query.experienceLevels?.length
                ? { experienceLevel: { in: query.experienceLevels } }
                : {}),
            ...(query.technologies?.length
                ? {
                      AND: [
                          {
                              OR: questionTechnologies
                                  .filter(({ value }) =>
                                      query.technologies!.includes(value),
                                  )
                                  .map(({ where }) => where),
                          },
                      ],
                  }
                : {}),
            ...(query.topic
                ? { topic: { equals: query.topic, mode: 'insensitive' } }
                : {}),
            ...(query.topics?.length ? { topic: { in: query.topics } } : {}),
            ...(query.targetRole
                ? {
                      targetRole: {
                          contains: query.targetRole,
                          mode: 'insensitive',
                      },
                  }
                : {}),
            ...(query.targetRoles?.length
                ? { targetRole: { in: query.targetRoles } }
                : {}),
            ...(query.bookmarked !== undefined && userId
                ? {
                      bookmarks: query.bookmarked
                          ? { some: { userId } }
                          : { none: { userId } },
                  }
                : {}),
            ...(query.practiced !== undefined && userId
                ? {
                      practiceAttempts: {
                          [query.practiced ? 'some' : 'none']: {
                              userId,
                              deletedAt: null,
                              submittedAt: { not: null },
                          },
                      },
                  }
                : {}),
            ...(search
                ? {
                      OR: [
                          {
                              content: {
                                  contains: search,
                                  mode: 'insensitive',
                              },
                          },
                          {
                              context: {
                                  contains: search,
                                  mode: 'insensitive',
                              },
                          },
                          { topic: { contains: search, mode: 'insensitive' } },
                          {
                              targetRole: {
                                  contains: search,
                                  mode: 'insensitive',
                              },
                          },
                      ],
                  }
                : {}),
        };
    }

    questionVisibilityWhere() {
        const previewEnabled =
            this.config.get<string>('NODE_ENV') === 'development' &&
            this.config.get<boolean>('QUESTION_BANK_DEV_PREVIEW') === true;

        return {
            publicationStatus: previewEnabled
                ? {
                      in: [
                          QuestionPublicationStatus.DRAFT,
                          QuestionPublicationStatus.PUBLISHED,
                      ],
                  }
                : QuestionPublicationStatus.PUBLISHED,
        } satisfies Prisma.QuestionWhereInput;
    }

    private notFound(): never {
        throw new NotFoundException({
            code: 'QUESTION_NOT_FOUND',
            message: 'Không tìm thấy câu hỏi.',
        });
    }
}

function questionOrderBy(
    sort: QuestionListSort,
): Prisma.QuestionOrderByWithRelationInput[] {
    if (sort === QuestionListSort.OLDEST)
        return [{ createdAt: 'asc' }, { id: 'asc' }];
    if (sort === QuestionListSort.TOPIC_ASC)
        return [{ topic: 'asc' }, { createdAt: 'desc' }, { id: 'desc' }];
    return [{ createdAt: 'desc' }, { id: 'desc' }];
}

function bookmarkOrderBy(
    sort: QuestionListSort,
): Prisma.QuestionBookmarkOrderByWithRelationInput[] {
    if (sort === QuestionListSort.OLDEST)
        return [{ createdAt: 'asc' }, { id: 'asc' }];
    if (sort === QuestionListSort.TOPIC_ASC)
        return [
            { question: { topic: 'asc' } },
            { createdAt: 'desc' },
            { id: 'desc' },
        ];
    return [{ createdAt: 'desc' }, { id: 'desc' }];
}

function serializeQuestion(question: {
    id: string;
    content: string;
    context: string | null;
    category: string;
    topic: string;
    difficulty: string;
    targetRole: string;
    experienceLevel: string | null;
    createdAt: Date;
    updatedAt: Date;
}) {
    return {
        id: question.id,
        content: question.content,
        context: question.context,
        category: question.category,
        topic: question.topic,
        difficulty: question.difficulty,
        targetRole: question.targetRole,
        experienceLevel: question.experienceLevel,
        createdAt: question.createdAt.toISOString(),
        updatedAt: question.updatedAt.toISOString(),
    };
}

function pagination(page: number, limit: number, total: number) {
    return { page, limit, total, totalPages: Math.ceil(total / limit) };
}
