import { Injectable } from '@nestjs/common';
import { isDeepStrictEqual } from 'node:util';
import { Prisma, QuestionRevisionStatus } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
    QuestionCatalogImportBatch,
    QuestionCatalogImportQuestion,
    questionCatalogImportBatchSchema,
} from './contracts/question-catalog-import.contract';

type Db = PrismaService | Prisma.TransactionClient;
export type ImportAction = 'CREATE' | 'UPDATE' | 'UNCHANGED' | 'CONFLICT';
export interface ImportItem {
    externalKey: string;
    action: ImportAction;
    code?: string;
    message?: string;
}
export interface ImportReport {
    mode: 'dry-run' | 'apply';
    total: number;
    valid: number;
    eligible: boolean;
    created: number;
    updated: number;
    unchanged: number;
    rejected: number;
    conflicts: number;
    suspectedDuplicates: Array<{ externalKey: string; matches: string }>;
    warnings: string[];
    items: ImportItem[];
}

const questionInclude = {
    primaryTopic: true,
    keyPoints: { orderBy: { sortOrder: 'asc' as const } },
    sources: { orderBy: { url: 'asc' as const } },
    revisions: {
        where: {
            status: {
                in: [
                    QuestionRevisionStatus.DRAFT,
                    QuestionRevisionStatus.IN_REVIEW,
                ],
            },
        },
        select: { id: true },
        take: 1,
    },
} satisfies Prisma.QuestionInclude;
type ImportQuestionRow = Prisma.QuestionGetPayload<{
    include: typeof questionInclude;
}>;

@Injectable()
export class QuestionCatalogImportService {
    constructor(private readonly prisma: PrismaService) {}

    async run(input: unknown, apply = false): Promise<ImportReport> {
        const parsed = questionCatalogImportBatchSchema.safeParse(input);
        if (!parsed.success)
            return invalidReport(
                apply,
                parsed.error.issues.map((issue) => ({
                    externalKey: String(issue.path[1] ?? 'batch'),
                    action: 'CONFLICT',
                    code: 'INVALID_INPUT',
                    message: issue.message,
                })),
            );
        if (!apply) return this.plan(this.prisma, parsed.data, 'dry-run');
        return this.prisma.$transaction(
            async (tx) => {
                const keys = parsed.data.questions
                    .map((q) => q.externalKey)
                    .sort();
                await tx.$queryRaw(
                    Prisma.sql`SELECT id FROM questions WHERE external_key IN (${Prisma.join(keys)}) ORDER BY id FOR UPDATE`,
                );
                const report = await this.plan(tx, parsed.data, 'apply');
                if (!report.eligible) return report;
                await this.applyTopics(tx, parsed.data);
                for (const item of report.items) {
                    const question = parsed.data.questions.find(
                        (q) => q.externalKey === item.externalKey,
                    )!;
                    if (item.action === 'CREATE')
                        await this.createQuestion(tx, question);
                    if (item.action === 'UPDATE')
                        await this.updateQuestion(tx, question);
                }
                return report;
            },
            { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
    }

    private async plan(
        db: Db,
        batch: QuestionCatalogImportBatch,
        mode: ImportReport['mode'],
    ): Promise<ImportReport> {
        const topicKeys = new Set([
            ...batch.topics.map((t) => t.key),
            ...batch.questions.map((q) => q.primaryTopicKey),
        ]);
        const topics = await db.questionTopic.findMany({
            where: { key: { in: [...topicKeys] } },
            include: { parent: { select: { key: true } } },
        });
        const topicMap = new Map(topics.map((t) => [t.key, t]));
        const topicConflicts = new Set<string>();
        for (const topic of batch.topics) {
            const existing = topicMap.get(topic.key);
            if (
                existing &&
                (existing.name !== topic.name ||
                    (existing.parent?.key ?? null) !== topic.parentKey)
            )
                topicConflicts.add(topic.key);
            if (
                topic.parentKey &&
                !topicMap.has(topic.parentKey) &&
                !batch.topics.some((t) => t.key === topic.parentKey)
            )
                topicConflicts.add(topic.key);
        }
        const existing = await db.question.findMany({
            where: {
                externalKey: { in: batch.questions.map((q) => q.externalKey) },
            },
            include: questionInclude,
        });
        const existingMap = new Map(existing.map((q) => [q.externalKey!, q]));
        const allContent = await db.question.findMany({
            select: { externalKey: true, content: true },
        });
        const suspectedDuplicates: ImportReport['suspectedDuplicates'] = [];
        const items: ImportItem[] = [];
        for (const question of batch.questions) {
            if (
                (!topicMap.has(question.primaryTopicKey) &&
                    !batch.topics.some(
                        (t) => t.key === question.primaryTopicKey,
                    )) ||
                topicConflicts.has(question.primaryTopicKey)
            ) {
                items.push({
                    externalKey: question.externalKey,
                    action: 'CONFLICT',
                    code: topicConflicts.has(question.primaryTopicKey)
                        ? 'TOPIC_CONFLICT'
                        : 'MISSING_TOPIC',
                    message: question.primaryTopicKey,
                });
                continue;
            }
            for (const candidate of [
                ...allContent,
                ...batch.questions
                    .filter((q) => q.externalKey !== question.externalKey)
                    .map((q) => ({
                        externalKey: q.externalKey,
                        content: q.content,
                    })),
            ]) {
                if (candidate.externalKey === question.externalKey) continue;
                const score = similarity(question.content, candidate.content);
                if (score === 1)
                    suspectedDuplicates.push({
                        externalKey: question.externalKey,
                        matches: candidate.externalKey ?? 'legacy-question',
                    });
                else if (score >= 0.82)
                    suspectedDuplicates.push({
                        externalKey: question.externalKey,
                        matches: candidate.externalKey ?? 'legacy-question',
                    });
            }
            const row = existingMap.get(question.externalKey);
            if (!row) {
                items.push({
                    externalKey: question.externalKey,
                    action: 'CREATE',
                });
                continue;
            }
            if (sameQuestion(row, question)) {
                items.push({
                    externalKey: question.externalKey,
                    action: 'UNCHANGED',
                });
                continue;
            }
            if (
                row.publicationStatus !== 'DRAFT' ||
                !['DRAFT', 'CHANGES_REQUESTED'].includes(row.reviewStatus) ||
                row.revisions.length
            ) {
                items.push({
                    externalKey: question.externalKey,
                    action: 'CONFLICT',
                    code: 'QUESTION_LOCKED',
                    message: `${row.publicationStatus}/${row.reviewStatus}`,
                });
                continue;
            }
            items.push({ externalKey: question.externalKey, action: 'UPDATE' });
        }
        const count = (action: ImportAction) =>
            items.filter((item) => item.action === action).length;
        return {
            mode,
            total: batch.questions.length,
            valid: batch.questions.length,
            eligible:
                !count('CONFLICT') &&
                !topicConflicts.size &&
                !suspectedDuplicates.length,
            created: count('CREATE'),
            updated: count('UPDATE'),
            unchanged: count('UNCHANGED'),
            rejected: 0,
            conflicts: count('CONFLICT') + topicConflicts.size,
            suspectedDuplicates: uniqueDuplicates(suspectedDuplicates),
            warnings: suspectedDuplicates.length
                ? ['Suspected duplicate content requires editorial review.']
                : [],
            items,
        };
    }

    private async applyTopics(
        tx: Prisma.TransactionClient,
        batch: QuestionCatalogImportBatch,
    ) {
        const pending = [...batch.topics];
        while (pending.length) {
            const index = pending.findIndex(
                (topic) =>
                    !topic.parentKey ||
                    !pending.some(
                        (candidate) => candidate.key === topic.parentKey,
                    ),
            );
            if (index < 0) throw new Error('Cyclic topic hierarchy');
            const topic = pending.splice(index, 1)[0];
            const existing = await tx.questionTopic.findUnique({
                where: { key: topic.key },
            });
            if (!existing) {
                const parent = topic.parentKey
                    ? await tx.questionTopic.findUniqueOrThrow({
                          where: { key: topic.parentKey },
                      })
                    : null;
                await tx.questionTopic.create({
                    data: {
                        key: topic.key,
                        name: topic.name,
                        parentId: parent?.id,
                        sortOrder: topic.sortOrder,
                        isActive: topic.isActive,
                    },
                });
            }
        }
    }

    private async createQuestion(
        tx: Prisma.TransactionClient,
        q: QuestionCatalogImportQuestion,
    ) {
        const topic = await tx.questionTopic.findUniqueOrThrow({
            where: { key: q.primaryTopicKey },
        });
        await tx.question.create({
            data: {
                externalKey: q.externalKey,
                content: q.content,
                context: q.context,
                referenceAnswer: q.referenceAnswer,
                explanation: q.explanation,
                category: q.category,
                topic: q.topic,
                primaryTopicId: topic.id,
                difficulty: q.difficulty,
                targetRole: q.targetRole,
                experienceLevel: q.experienceLevel,
                evaluationRubric: q.evaluationRubric,
                keyPoints: { create: q.keyPoints },
                sources: {
                    create: q.sources.map((s) => ({
                        ...s,
                        accessedAt: new Date(s.accessedAt),
                    })),
                },
            },
        });
    }

    private async updateQuestion(
        tx: Prisma.TransactionClient,
        q: QuestionCatalogImportQuestion,
    ) {
        const row = await tx.question.findUniqueOrThrow({
            where: { externalKey: q.externalKey },
            include: questionInclude,
        });
        const topic = await tx.questionTopic.findUniqueOrThrow({
            where: { key: q.primaryTopicKey },
        });
        await tx.question.update({
            where: { id: row.id },
            data: {
                content: q.content,
                context: q.context,
                referenceAnswer: q.referenceAnswer,
                explanation: q.explanation,
                category: q.category,
                topic: q.topic,
                primaryTopicId: topic.id,
                difficulty: q.difficulty,
                targetRole: q.targetRole,
                experienceLevel: q.experienceLevel,
                evaluationRubric: q.evaluationRubric,
                reviewStatus: 'DRAFT',
                reviewedAt: null,
                verifiedAt: null,
            },
        });
        const wantedPoints = new Map(q.keyPoints.map((p) => [p.key, p]));
        const removedPointKeys = row.keyPoints
            .filter((point) => !wantedPoints.has(point.key))
            .map((point) => point.key);
        if (removedPointKeys.length)
            await tx.questionKeyPoint.deleteMany({
                where: { questionId: row.id, key: { in: removedPointKeys } },
            });
        for (const point of q.keyPoints) {
            const existing = row.keyPoints.find(
                (item) => item.key === point.key,
            );
            if (!existing)
                await tx.questionKeyPoint.create({
                    data: { questionId: row.id, ...point },
                });
            else if (
                existing.description !== point.description ||
                existing.sortOrder !== point.sortOrder ||
                existing.isRequired !== point.isRequired
            )
                await tx.questionKeyPoint.update({
                    where: { id: existing.id },
                    data: point,
                });
        }
        const wantedSources = new Map(q.sources.map((s) => [s.url, s]));
        const removedSourceUrls = row.sources
            .filter((source) => !wantedSources.has(source.url))
            .map((source) => source.url);
        if (removedSourceUrls.length)
            await tx.questionSource.deleteMany({
                where: { questionId: row.id, url: { in: removedSourceUrls } },
            });
        for (const source of q.sources) {
            const existing = row.sources.find(
                (item) => item.url === source.url,
            );
            const accessedAt = new Date(source.accessedAt);
            if (!existing)
                await tx.questionSource.create({
                    data: { questionId: row.id, ...source, accessedAt },
                });
            else if (
                existing.title !== source.title ||
                existing.publisher !== source.publisher ||
                existing.sourceType !== source.sourceType ||
                existing.license !== source.license ||
                existing.accessedAt.getTime() !== accessedAt.getTime()
            )
                await tx.questionSource.update({
                    where: { id: existing.id },
                    data: { ...source, accessedAt },
                });
        }
    }
}

function sameQuestion(
    row: ImportQuestionRow,
    q: QuestionCatalogImportQuestion,
) {
    const current = {
        content: row.content,
        context: row.context,
        referenceAnswer: row.referenceAnswer,
        explanation: row.explanation,
        category: row.category,
        topic: row.topic,
        primaryTopicKey: row.primaryTopic?.key,
        difficulty: row.difficulty,
        targetRole: row.targetRole,
        experienceLevel: row.experienceLevel,
        evaluationRubric: row.evaluationRubric,
        keyPoints: row.keyPoints.map(
            ({ key, description, sortOrder, isRequired }) => ({
                key,
                description,
                sortOrder,
                isRequired,
            }),
        ),
        sources: row.sources
            .map(
                ({
                    url,
                    title,
                    publisher,
                    sourceType,
                    license,
                    accessedAt,
                }) => ({
                    url,
                    title,
                    publisher,
                    sourceType,
                    license,
                    accessedAt: accessedAt.toISOString(),
                }),
            )
            .sort((a, b) => a.url.localeCompare(b.url)),
    };
    const { externalKey: _externalKey, ...content } = q;
    const wanted = {
        ...content,
        sources: [...q.sources].sort((a, b) => a.url.localeCompare(b.url)),
    };
    return isDeepStrictEqual(current, wanted);
}
function normalize(value: string) {
    return value
        .toLowerCase()
        .normalize('NFKC')
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();
}
function similarity(a: string, b: string) {
    const left = new Set(normalize(a).split(' '));
    const right = new Set(normalize(b).split(' '));
    const intersection = [...left].filter((v) => right.has(v)).length;
    return intersection / Math.max(new Set([...left, ...right]).size, 1);
}
function uniqueDuplicates(items: ImportReport['suspectedDuplicates']) {
    return [
        ...new Map(
            items.map((item) => [`${item.externalKey}|${item.matches}`, item]),
        ).values(),
    ];
}
function invalidReport(apply: boolean, items: ImportItem[]): ImportReport {
    return {
        mode: apply ? 'apply' : 'dry-run',
        total: 0,
        valid: 0,
        eligible: false,
        created: 0,
        updated: 0,
        unchanged: 0,
        rejected: items.length,
        conflicts: 0,
        suspectedDuplicates: [],
        warnings: [],
        items,
    };
}
