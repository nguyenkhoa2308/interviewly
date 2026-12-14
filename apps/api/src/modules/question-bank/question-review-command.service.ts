import {
    BadRequestException,
    ConflictException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import {
    Prisma,
    QuestionPublicationStatus,
    QuestionRevisionStatus,
    QuestionReviewAction,
    QuestionReviewStatus,
} from '../../generated/prisma/client';
import { TrustedReviewPrismaService } from '../../prisma/trusted-review-prisma.service';
import { adminReviewResultSchema } from './contracts/admin-question.contract';
import { publicationReadyQuestionSchema } from './contracts/catalog-content.contract';
import {
    isValidQuestionReviewTransition,
    questionReviewCommandSchema,
    type QuestionReviewCommand,
} from './contracts/question-review.contract';

const reviewQuestionInclude = {
    primaryTopic: { select: { key: true } },
    keyPoints: { orderBy: { sortOrder: 'asc' as const } },
    sources: { orderBy: { url: 'asc' as const } },
} satisfies Prisma.QuestionInclude;

@Injectable()
export class QuestionReviewCommandService {
    constructor(private readonly trusted: TrustedReviewPrismaService) {}

    async review(
        questionId: string,
        actorUserId: string,
        input: QuestionReviewCommand,
    ) {
        const parsed = questionReviewCommandSchema.safeParse(input);
        if (!parsed.success)
            throw new BadRequestException({
                code: 'QUESTION_REVIEW_INVALID_COMMAND',
                message: 'Review command is invalid.',
                issues: parsed.error.issues.map((issue) => ({
                    path: issue.path,
                    message: issue.message,
                })),
            });
        const command = parsed.data;
        const client = this.trusted.getClient();
        try {
            return await client.$transaction(
                async (tx) => {
                    await lockQuestion(tx, questionId);
                    const question = await tx.question.findUnique({
                        where: { id: questionId },
                        include: reviewQuestionInclude,
                    });
                    if (!question) notFound();
                    if (
                        question.contentVersion !== command.expectedContentVersion ||
                        question.rubricVersion !== command.expectedRubricVersion
                    )
                        conflict(
                            'QUESTION_REVIEW_STALE_VERSION',
                            'Question content or rubric changed before review.',
                        );
                    if (question.publicationStatus !== QuestionPublicationStatus.DRAFT)
                        conflict(
                            'QUESTION_REVIEW_PUBLICATION_CONFLICT',
                            'Only unpublished draft Questions can be reviewed.',
                        );

                    const nextStatus = nextReviewStatus(command.action);
                    if (
                        !isValidQuestionReviewTransition(
                            command.action,
                            question.reviewStatus,
                            nextStatus,
                        )
                    )
                        conflict(
                            'QUESTION_REVIEW_INVALID_TRANSITION',
                            `Cannot apply ${command.action} from ${question.reviewStatus}.`,
                        );

                    const reason = command.reason?.trim() || null;
                    if (
                        (command.action === QuestionReviewAction.REQUEST_CHANGES ||
                            command.action === QuestionReviewAction.REJECT) &&
                        !reason
                    )
                        throw new BadRequestException({
                            code: 'QUESTION_REVIEW_REASON_REQUIRED',
                            message: 'A meaningful reason is required.',
                        });

                    const reviewedAt = isDecision(command.action)
                        ? new Date()
                        : question.reviewedAt;
                    if (command.action === QuestionReviewAction.APPROVE)
                        assertApprovalReady(question, reviewedAt!);

                    // The event must be inserted before the Question update so the
                    // Question trigger can see matching evidence. Its deferred
                    // constraint verifies the lifecycle update before commit.
                    await tx.questionReviewEvent.create({
                        data: {
                            questionId,
                            actorUserId,
                            action: command.action,
                            previousStatus: question.reviewStatus,
                            newStatus: nextStatus,
                            contentVersion: question.contentVersion,
                            rubricVersion: question.rubricVersion,
                            reason,
                        },
                    });

                    const result = await tx.question.updateMany({
                        where: {
                            id: questionId,
                            reviewStatus: question.reviewStatus,
                            publicationStatus: QuestionPublicationStatus.DRAFT,
                            contentVersion: question.contentVersion,
                            rubricVersion: question.rubricVersion,
                        },
                        data: {
                            reviewStatus: nextStatus,
                            ...(isDecision(command.action) ? { reviewedAt } : {}),
                            ...(command.action === QuestionReviewAction.APPROVE
                                ? {
                                      approvedContentVersion: question.contentVersion,
                                      approvedRubricVersion: question.rubricVersion,
                                  }
                                : {}),
                        },
                    });
                    if (result.count !== 1)
                        conflict(
                            'QUESTION_REVIEW_CONFLICT',
                            'Question changed while review was in progress.',
                        );

                    const updated = await tx.question.findUniqueOrThrow({
                        where: { id: questionId },
                        select: reviewResultSelect,
                    });
                    return serializeReviewResult(updated);
                },
                { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
            );
        } catch (error) {
            throw mapDatabaseConflict(error, 'QUESTION_REVIEW_CONFLICT');
        }
    }

    async publish(
        questionId: string,
        expectedContentVersion: number,
        expectedRubricVersion: number,
    ) {
        const client = this.trusted.getClient();
        try {
            return await client.$transaction(
                async (tx) => {
                    await lockQuestion(tx, questionId);
                    const question = await tx.question.findUnique({
                        where: { id: questionId },
                        include: {
                            ...reviewQuestionInclude,
                            reviewEvents: {
                                where: { action: QuestionReviewAction.APPROVE },
                                orderBy: { createdAt: 'desc' },
                                take: 1,
                            },
                            revisions: {
                                where: {
                                    status: {
                                        in: [
                                            QuestionRevisionStatus.DRAFT,
                                            QuestionRevisionStatus.IN_REVIEW,
                                            QuestionRevisionStatus.CHANGES_REQUESTED,
                                        ],
                                    },
                                },
                                select: { id: true },
                                take: 1,
                            },
                        },
                    });
                    if (!question) notFound();
                    if (question.publicationStatus !== QuestionPublicationStatus.DRAFT)
                        conflict(
                            'QUESTION_ALREADY_PUBLISHED',
                            'Question is not an unpublished draft.',
                        );
                    if (
                        question.contentVersion !== expectedContentVersion ||
                        question.rubricVersion !== expectedRubricVersion
                    )
                        conflict(
                            'QUESTION_PUBLICATION_STALE_VERSION',
                            'Question content or rubric changed before publication.',
                        );
                    if (question.reviewStatus !== QuestionReviewStatus.APPROVED)
                        conflict(
                            'QUESTION_NOT_APPROVED',
                            'Question must be approved before publication.',
                        );
                    if (question.revisions.length)
                        conflict(
                            'QUESTION_PENDING_REVISION',
                            'Question has a pending revision.',
                        );
                    const approval = question.reviewEvents[0];
                    if (
                        !approval ||
                        approval.contentVersion !== question.contentVersion ||
                        approval.rubricVersion !== question.rubricVersion ||
                        approval.newStatus !== QuestionReviewStatus.APPROVED
                    )
                        conflict(
                            'QUESTION_APPROVAL_EVIDENCE_MISSING',
                            'Committed approval evidence does not match the current version.',
                        );

                    assertApprovalReady(question, question.reviewedAt!);
                    const result = await tx.question.updateMany({
                        where: {
                            id: questionId,
                            publicationStatus: QuestionPublicationStatus.DRAFT,
                            reviewStatus: QuestionReviewStatus.APPROVED,
                            contentVersion: expectedContentVersion,
                            rubricVersion: expectedRubricVersion,
                            approvedContentVersion: expectedContentVersion,
                            approvedRubricVersion: expectedRubricVersion,
                        },
                        data: {
                            publicationStatus: QuestionPublicationStatus.PUBLISHED,
                        },
                    });
                    if (result.count !== 1)
                        conflict(
                            'QUESTION_PUBLICATION_CONFLICT',
                            'Question changed while publication was in progress.',
                        );
                    return {
                        id: questionId,
                        publicationStatus: QuestionPublicationStatus.PUBLISHED,
                        contentVersion: question.contentVersion,
                        rubricVersion: question.rubricVersion,
                    };
                },
                { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
            );
        } catch (error) {
            throw mapDatabaseConflict(error, 'QUESTION_PUBLICATION_CONFLICT');
        }
    }
}

const reviewResultSelect = {
    id: true,
    reviewStatus: true,
    publicationStatus: true,
    contentVersion: true,
    rubricVersion: true,
    approvedContentVersion: true,
    approvedRubricVersion: true,
    reviewedAt: true,
    verifiedAt: true,
} satisfies Prisma.QuestionSelect;

function nextReviewStatus(action: QuestionReviewAction): QuestionReviewStatus {
    if (action === QuestionReviewAction.START_REVIEW || action === QuestionReviewAction.REOPEN)
        return QuestionReviewStatus.IN_REVIEW;
    if (action === QuestionReviewAction.APPROVE)
        return QuestionReviewStatus.APPROVED;
    if (action === QuestionReviewAction.REQUEST_CHANGES)
        return QuestionReviewStatus.CHANGES_REQUESTED;
    return QuestionReviewStatus.REJECTED;
}

function isDecision(action: QuestionReviewAction) {
    return (
        action === QuestionReviewAction.APPROVE ||
        action === QuestionReviewAction.REQUEST_CHANGES ||
        action === QuestionReviewAction.REJECT
    );
}

function assertApprovalReady(
    question: Prisma.QuestionGetPayload<{ include: typeof reviewQuestionInclude }>,
    reviewedAt: Date,
) {
    const result = publicationReadyQuestionSchema.safeParse({
        externalKey: question.externalKey,
        content: question.content,
        context: question.context,
        referenceAnswer: question.referenceAnswer,
        explanation: question.explanation,
        category: question.category,
        topic: question.topic,
        primaryTopicKey: question.primaryTopic?.key,
        difficulty: question.difficulty,
        targetRole: question.targetRole,
        experienceLevel: question.experienceLevel,
        reviewStatus: QuestionReviewStatus.APPROVED,
        contentVersion: question.contentVersion,
        rubricVersion: question.rubricVersion,
        approvedContentVersion: question.contentVersion,
        approvedRubricVersion: question.rubricVersion,
        evaluationRubric: question.evaluationRubric,
        keyPoints: question.keyPoints.map((point) => ({
            key: point.key,
            description: point.description,
            sortOrder: point.sortOrder,
            isRequired: point.isRequired,
        })),
        sources: question.sources.map((source) => ({
            url: source.url,
            title: source.title,
            publisher: source.publisher,
            sourceType: source.sourceType,
            license: source.license,
            accessedAt: source.accessedAt.toISOString(),
        })),
        reviewedAt: reviewedAt.toISOString(),
        verifiedAt: question.verifiedAt?.toISOString() ?? null,
    });
    if (!result.success)
        throw new BadRequestException({
            code: 'QUESTION_NOT_READY_FOR_APPROVAL',
            message: 'Question content, rubric, key points or sources are incomplete.',
        });
}

async function lockQuestion(tx: Prisma.TransactionClient, questionId: string) {
    const rows = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
        SELECT "id" FROM "questions" WHERE "id" = ${questionId}::uuid FOR UPDATE
    `);
    if (!rows.length) notFound();
}

function serializeReviewResult(row: {
    id: string;
    reviewStatus: QuestionReviewStatus;
    publicationStatus: QuestionPublicationStatus;
    contentVersion: number;
    rubricVersion: number;
    approvedContentVersion: number | null;
    approvedRubricVersion: number | null;
    reviewedAt: Date | null;
    verifiedAt: Date | null;
}) {
    return adminReviewResultSchema.parse({
        ...row,
        reviewedAt: row.reviewedAt?.toISOString() ?? null,
        verifiedAt: row.verifiedAt?.toISOString() ?? null,
    });
}

function notFound(): never {
    throw new NotFoundException({ code: 'QUESTION_NOT_FOUND', message: 'Question not found.' });
}

function conflict(code: string, message: string): never {
    throw new ConflictException({ code, message });
}

function mapDatabaseConflict(error: unknown, fallbackCode: string): unknown {
    if (
        error instanceof BadRequestException ||
        error instanceof ConflictException ||
        error instanceof NotFoundException
    )
        return error;
    const prismaCode =
        typeof error === 'object' && error !== null && 'code' in error
            ? String(error.code)
            : null;
    const databaseMessage =
        error instanceof Error ? error.message : String(error);
    if (
        (prismaCode && ['P2004', 'P2010', 'P2034'].includes(prismaCode)) ||
        databaseMessage.includes('Code: `42501`') ||
        databaseMessage.includes('Code: `23514`') ||
        databaseMessage.includes('Code: `40001`')
    )
        return new ConflictException({
            code: fallbackCode,
            message: 'The Question changed or failed an integrity constraint.',
        });
    return error;
}
