import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { QuestionBankService } from '../question-bank/question-bank.service';

@Injectable()
export class SkillProgressRepository {
    constructor(
        private readonly prisma: PrismaService,
        private readonly catalog: QuestionBankService,
    ) {}

    targets(userId: string) {
        return this.prisma.jobDescription.findMany({
            where: { userId, deletedAt: null },
            orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
            select: {
                id: true,
                title: true,
                company: true,
                updatedAt: true,
                analyses: {
                    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
                    take: 1,
                    select: {
                        createdAt: true,
                        status: true,
                        requiredSkills: true,
                        preferredSkills: true,
                        matches: {
                            where: {
                                userId,
                                status: 'COMPLETED',
                                cv: { userId, deletedAt: null },
                            },
                            orderBy: [{ completedAt: 'desc' }, { id: 'desc' }],
                            take: 1,
                            select: {
                                skillGaps: true,
                                cvNameSnapshot: true,
                                jdUpdatedAtSnapshot: true,
                            },
                        },
                    },
                },
            },
        });
    }

    read(userId: string, from: Date, through: Date) {
        const completedAt = { gte: from, lte: through };
        return this.prisma.$transaction(
            [
                this.prisma.interviewEvaluation.findMany({
                    where: {
                        completedAt,
                        status: 'COMPLETED',
                        interview: { userId, status: 'COMPLETED' },
                    },
                    orderBy: [{ completedAt: 'desc' }, { id: 'desc' }],
                    select: {
                        interviewId: true,
                        completedAt: true,
                        rubricVersion: true,
                        reportData: true,
                        session: {
                            select: {
                                turns: {
                                    where: { answeredAt: { not: null } },
                                    select: { id: true },
                                },
                            },
                        },
                        interview: {
                            select: {
                                targetRole: true,
                                targetLevel: true,
                                interviewType: true,
                            },
                        },
                    },
                }),
                this.prisma.practiceAttempt.findMany({
                    where: {
                        userId,
                        deletedAt: null,
                        status: 'COMPLETED',
                        completedAt,
                        question: this.catalog.questionVisibilityWhere(),
                    },
                    orderBy: [{ completedAt: 'desc' }, { id: 'desc' }],
                    select: {
                        id: true,
                        completedAt: true,
                        score: true,
                        evaluationVersion: true,
                        questionSnapshot: true,
                        question: {
                            select: {
                                publicationStatus: true,
                                externalKey: true,
                                contentVersion: true,
                                rubricVersion: true,
                                primaryTopic: { select: { key: true } },
                            },
                        },
                    },
                }),
            ],
            { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
        );
    }
}
