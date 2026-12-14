import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
    adminQuestionDetailSchema,
    adminQuestionListItemSchema,
} from './contracts/admin-question.contract';
import {
    AdminListQuestionsQueryDto,
    AdminQuestionSort,
} from './dto/admin-list-questions-query.dto';

@Injectable()
export class AdminQuestionQueryService {
    constructor(private readonly prisma: PrismaService) {}

    async list(query: AdminListQuestionsQueryDto) {
        const where = this.where(query);
        const [rows, total] = await this.prisma.$transaction([
            this.prisma.question.findMany({
                where,
                orderBy: orderBy(query.sort),
                skip: (query.page - 1) * query.limit,
                take: query.limit,
                select: {
                    id: true,
                    externalKey: true,
                    content: true,
                    topic: true,
                    primaryTopic: { select: { key: true, name: true } },
                    category: true,
                    difficulty: true,
                    targetRole: true,
                    experienceLevel: true,
                    reviewStatus: true,
                    publicationStatus: true,
                    contentVersion: true,
                    rubricVersion: true,
                    updatedAt: true,
                },
            }),
            this.prisma.question.count({ where }),
        ]);

        return {
            items: rows.map((row) =>
                adminQuestionListItemSchema.parse({
                    ...row,
                    updatedAt: row.updatedAt.toISOString(),
                }),
            ),
            pagination: {
                page: query.page,
                limit: query.limit,
                total,
                totalPages: Math.ceil(total / query.limit),
            },
        };
    }

    async detail(questionId: string) {
        const row = await this.prisma.question.findUnique({
            where: { id: questionId },
            include: {
                primaryTopic: { select: { key: true, name: true } },
                keyPoints: { orderBy: { sortOrder: 'asc' } },
                sources: { orderBy: { url: 'asc' } },
                reviewEvents: {
                    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
                    include: {
                        actor: { select: { id: true, fullName: true } },
                    },
                },
                revisions: {
                    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
                    select: {
                        id: true,
                        contentVersion: true,
                        rubricVersion: true,
                        status: true,
                        reviewedAt: true,
                        verifiedAt: true,
                        createdAt: true,
                    },
                },
            },
        });
        if (!row) notFound();
        const {
            primaryTopicId: _primaryTopicId,
            publishedRevisionId: _publishedRevisionId,
            ...serializableRow
        } = row;

        return adminQuestionDetailSchema.parse({
            ...serializableRow,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
            reviewedAt: row.reviewedAt?.toISOString() ?? null,
            verifiedAt: row.verifiedAt?.toISOString() ?? null,
            keyPoints: row.keyPoints.map((point) => ({
                key: point.key,
                description: point.description,
                sortOrder: point.sortOrder,
                isRequired: point.isRequired,
            })),
            sources: row.sources.map((source) => ({
                url: source.url,
                title: source.title,
                publisher: source.publisher,
                sourceType: source.sourceType,
                license: source.license,
                accessedAt: source.accessedAt.toISOString(),
            })),
            reviewEvents: row.reviewEvents.map((event) => ({
                ...event,
                createdAt: event.createdAt.toISOString(),
            })),
            revisions: row.revisions.map(({ status, ...revision }) => ({
                ...revision,
                reviewStatus: status,
                reviewedAt: revision.reviewedAt?.toISOString() ?? null,
                verifiedAt: revision.verifiedAt?.toISOString() ?? null,
                createdAt: revision.createdAt.toISOString(),
            })),
        });
    }

    private where(query: AdminListQuestionsQueryDto): Prisma.QuestionWhereInput {
        const search = query.search?.trim();
        return {
            ...(query.category ? { category: query.category } : {}),
            ...(query.difficulty ? { difficulty: query.difficulty } : {}),
            ...(query.reviewStatus ? { reviewStatus: query.reviewStatus } : {}),
            ...(query.publicationStatus
                ? { publicationStatus: query.publicationStatus }
                : {}),
            ...(query.topic
                ? {
                      OR: [
                          { primaryTopic: { key: query.topic } },
                          { topic: { equals: query.topic, mode: 'insensitive' } },
                      ],
                  }
                : {}),
            ...(search
                ? {
                      AND: [
                          {
                              OR: [
                                  { content: { contains: search, mode: 'insensitive' } },
                                  { externalKey: { contains: search, mode: 'insensitive' } },
                                  { topic: { contains: search, mode: 'insensitive' } },
                                  { targetRole: { contains: search, mode: 'insensitive' } },
                              ],
                          },
                      ],
                  }
                : {}),
        };
    }
}

function orderBy(sort: AdminQuestionSort): Prisma.QuestionOrderByWithRelationInput[] {
    if (sort === AdminQuestionSort.UPDATED_ASC)
        return [{ updatedAt: 'asc' }, { id: 'asc' }];
    if (sort === AdminQuestionSort.CREATED_DESC)
        return [{ createdAt: 'desc' }, { id: 'desc' }];
    if (sort === AdminQuestionSort.EXTERNAL_KEY_ASC)
        return [{ externalKey: 'asc' }, { id: 'asc' }];
    return [{ updatedAt: 'desc' }, { id: 'desc' }];
}

function notFound(): never {
    throw new NotFoundException({
        code: 'QUESTION_NOT_FOUND',
        message: 'Không tìm thấy câu hỏi.',
    });
}
