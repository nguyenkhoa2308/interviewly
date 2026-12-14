import { z } from 'zod';
import {
    catalogQuestionDifficultySchema,
    questionCategorySchema,
    questionExperienceLevelSchema,
} from './question-practice.contract';

const isoTimestampSchema = z.string().datetime({ offset: true });
const requiredText = (max: number) => z.string().trim().min(1).max(max);
const stableKeySchema = z
    .string()
    .trim()
    .min(3)
    .max(180)
    .regex(
        /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/,
        'Stable keys must use lowercase alphanumeric segments',
    );

export const questionReviewStatuses = [
    'DRAFT',
    'IN_REVIEW',
    'APPROVED',
    'CHANGES_REQUESTED',
    'REJECTED',
] as const;
export const questionReviewStatusSchema = z.enum(questionReviewStatuses);
export const questionRevisionKinds = [
    'LEGACY_SNAPSHOT',
    'PUBLISHED_BASELINE',
    'PROPOSAL',
] as const;
export const questionRevisionKindSchema = z.enum(questionRevisionKinds);
export const questionRevisionStatuses = [
    'BASELINE',
    'DRAFT',
    'IN_REVIEW',
    'APPROVED',
    'CHANGES_REQUESTED',
    'REJECTED',
    'PROMOTED',
] as const;
export const questionRevisionStatusSchema = z.enum(questionRevisionStatuses);

export const questionTopicSchema = z
    .object({
        key: stableKeySchema,
        name: requiredText(150),
        parentKey: stableKeySchema.nullable(),
        sortOrder: z.number().int().nonnegative(),
        isActive: z.boolean(),
    })
    .strict();

export const questionKeyPointSchema = z
    .object({
        key: stableKeySchema.max(120),
        description: requiredText(1_000),
        sortOrder: z.number().int().nonnegative(),
        isRequired: z.boolean(),
    })
    .strict();

export const questionSourceReferenceSchema = z
    .object({
        url: z.url().max(2_048),
        title: requiredText(300),
        publisher: requiredText(200).nullable(),
        sourceType: requiredText(80),
        license: requiredText(120).nullable(),
        accessedAt: isoTimestampSchema,
    })
    .strict();

export const rubricMisconceptionSchema = z
    .object({
        key: stableKeySchema.max(120),
        description: requiredText(1_000),
        severity: z.enum(['MINOR', 'MAJOR']),
    })
    .strict();

export const semanticRubricCriterionSchema = z
    .object({
        key: stableKeySchema.max(120),
        description: requiredText(1_000),
        weight: z.number().int().min(1).max(100),
        expectedEvidence: z.array(requiredText(1_000)).min(1).max(12),
        missingEvidenceGuidance: requiredText(1_000),
        incorrectEvidenceGuidance: requiredText(1_000),
        misconceptionIndicators: z.array(rubricMisconceptionSchema).max(12),
        acceptableAlternatives: z.array(requiredText(1_000)).max(12),
    })
    .strict();

export const semanticEvaluationRubricSchema = z
    .object({
        schemaVersion: z.literal(1),
        rubricVersion: z.number().int().min(1),
        evaluationMode: z.literal('SEMANTIC_EVIDENCE'),
        instructions: requiredText(2_000),
        criteria: z.array(semanticRubricCriterionSchema).min(1).max(20),
    })
    .strict()
    .superRefine((rubric, context) => {
        validateUniqueKeys(
            rubric.criteria,
            context,
            ['criteria'],
            'Rubric criterion keys must be unique',
        );
        if (
            rubric.criteria.reduce(
                (total, criterion) => total + criterion.weight,
                0,
            ) !== 100
        ) {
            context.addIssue({
                code: 'custom',
                message: 'Rubric criterion weights must total 100',
                path: ['criteria'],
            });
        }
    });

const catalogQuestionContentShape = {
    externalKey: stableKeySchema,
    content: requiredText(5_000),
    context: requiredText(10_000).nullable(),
    referenceAnswer: requiredText(10_000),
    explanation: requiredText(20_000),
    category: questionCategorySchema,
    topic: requiredText(150),
    primaryTopicKey: stableKeySchema,
    difficulty: catalogQuestionDifficultySchema,
    targetRole: requiredText(150),
    experienceLevel: questionExperienceLevelSchema.nullable(),
    contentVersion: z.number().int().min(1),
    rubricVersion: z.number().int().min(1),
    evaluationRubric: semanticEvaluationRubricSchema,
    keyPoints: z.array(questionKeyPointSchema).min(1).max(30),
    sources: z.array(questionSourceReferenceSchema).min(1).max(30),
    reviewedAt: isoTimestampSchema,
    verifiedAt: isoTimestampSchema.nullable(),
} as const;

export const publicationReadyQuestionSchema = z
    .object({
        ...catalogQuestionContentShape,
        reviewStatus: z.literal('APPROVED'),
        approvedContentVersion: z.number().int().min(1),
        approvedRubricVersion: z.number().int().min(1),
    })
    .strict()
    .superRefine((content, context) => {
        validateCatalogCollections(content, context);
        if (content.approvedContentVersion !== content.contentVersion)
            context.addIssue({
                code: 'custom',
                path: ['approvedContentVersion'],
                message: 'Approved content version must match current content',
            });
        if (content.approvedRubricVersion !== content.rubricVersion)
            context.addIssue({
                code: 'custom',
                path: ['approvedRubricVersion'],
                message: 'Approved rubric version must match current rubric',
            });
    });

export const questionRevisionSnapshotSchema = z
    .object({
        id: z.string().uuid(),
        questionId: z.string().uuid(),
        ...catalogQuestionContentShape,
        kind: questionRevisionKindSchema,
        status: questionRevisionStatusSchema,
        revisionNumber: z.number().int().nonnegative(),
        baseContentVersion: z.number().int().min(1).nullable(),
        baseRubricVersion: z.number().int().min(1).nullable(),
        revisionVersion: z.number().int().min(1),
        approvedRevisionVersion: z.number().int().min(1).nullable(),
        createdByUserId: z.string().uuid().nullable(),
        updatedByUserId: z.string().uuid().nullable(),
        promotedAt: isoTimestampSchema.nullable(),
        createdAt: isoTimestampSchema,
        updatedAt: isoTimestampSchema,
    })
    .strict()
    .superRefine((revision, context) => {
        validateCatalogCollections(revision, context);
        const isProposal = revision.kind === 'PROPOSAL';
        if (
            isProposal &&
            (!revision.baseContentVersion ||
                !revision.baseRubricVersion ||
                !revision.createdByUserId ||
                !revision.updatedByUserId)
        )
            context.addIssue({
                code: 'custom',
                path: ['kind'],
                message: 'Revision proposals require base versions and actor ownership',
            });
        const approvalRequired =
            isProposal && ['APPROVED', 'PROMOTED'].includes(revision.status);
        if (
            approvalRequired !==
            (revision.approvedRevisionVersion === revision.revisionVersion)
        )
            context.addIssue({
                code: 'custom',
                path: ['approvedRevisionVersion'],
                message: 'Approval must bind exactly the approved revision version',
            });
    });

const questionRevisionEditableContentSchema = z
    .object(catalogQuestionContentShape)
    .omit({
        contentVersion: true,
        rubricVersion: true,
        reviewedAt: true,
        verifiedAt: true,
    })
    .strict()
    .superRefine(validateRevisionCollections);

export const createQuestionRevisionProposalSchema =
    questionRevisionEditableContentSchema.safeExtend({
        expectedBaseContentVersion: z.number().int().min(1),
        expectedBaseRubricVersion: z.number().int().min(1),
    });

export const editQuestionRevisionProposalSchema =
    questionRevisionEditableContentSchema.safeExtend({
        expectedRevisionVersion: z.number().int().min(1),
    });

export const questionRevisionApprovalBindingSchema = z
    .object({
        status: z.enum(['APPROVED', 'PROMOTED']),
        revisionVersion: z.number().int().min(1),
        approvedRevisionVersion: z.number().int().min(1),
    })
    .strict()
    .refine(
        (binding) =>
            binding.revisionVersion === binding.approvedRevisionVersion,
        {
            path: ['approvedRevisionVersion'],
            message: 'Approved revision version must match the current revision',
        },
    );

const catalogBatchQuestionSchema = z
    .object({
        ...catalogQuestionContentShape,
        reviewStatus: questionReviewStatusSchema,
    })
    .strict()
    .superRefine(validateCatalogCollections);

export const questionCatalogBatchSchema = z
    .object({
        topics: z.array(questionTopicSchema),
        questions: z.array(catalogBatchQuestionSchema),
    })
    .strict()
    .superRefine((batch, context) => {
        validateUniqueKeys(
            batch.topics,
            context,
            ['topics'],
            'Topic keys must be unique',
        );
        validateUniqueKeys(
            batch.questions,
            context,
            ['questions'],
            'Question external keys must be unique',
            'externalKey',
        );

        const topicKeys = new Set(batch.topics.map((topic) => topic.key));
        batch.topics.forEach((topic, index) => {
            if (topic.parentKey && !topicKeys.has(topic.parentKey)) {
                context.addIssue({
                    code: 'custom',
                    message: 'Parent topic key does not exist in the batch',
                    path: ['topics', index, 'parentKey'],
                });
            }
        });
        batch.questions.forEach((question, index) => {
            if (!topicKeys.has(question.primaryTopicKey)) {
                context.addIssue({
                    code: 'custom',
                    message: 'Primary topic key does not exist in the batch',
                    path: ['questions', index, 'primaryTopicKey'],
                });
            }
        });
    });

export type SemanticEvaluationRubric = z.infer<
    typeof semanticEvaluationRubricSchema
>;
export type PublicationReadyQuestion = z.infer<
    typeof publicationReadyQuestionSchema
>;
export type QuestionRevisionSnapshot = z.infer<
    typeof questionRevisionSnapshotSchema
>;
export type CreateQuestionRevisionProposal = z.infer<
    typeof createQuestionRevisionProposalSchema
>;
export type EditQuestionRevisionProposal = z.infer<
    typeof editQuestionRevisionProposalSchema
>;

function validateCatalogCollections(
    content: {
        rubricVersion: number;
        evaluationRubric: { rubricVersion: number };
        keyPoints: Array<{ key: string; sortOrder: number }>;
        sources: Array<{ url: string }>;
    },
    context: z.RefinementCtx,
) {
    if (content.evaluationRubric.rubricVersion !== content.rubricVersion) {
        context.addIssue({
            code: 'custom',
            message: 'Rubric payload version must match rubricVersion',
            path: ['evaluationRubric', 'rubricVersion'],
        });
    }
    validateUniqueKeys(
        content.keyPoints,
        context,
        ['keyPoints'],
        'Key point keys must be unique',
    );

    const orders = new Set<number>();
    content.keyPoints.forEach((point, index) => {
        if (orders.has(point.sortOrder)) {
            context.addIssue({
                code: 'custom',
                message: 'Key point sort orders must be unique',
                path: ['keyPoints', index, 'sortOrder'],
            });
        }
        orders.add(point.sortOrder);
    });

    const urls = new Set<string>();
    content.sources.forEach((source, index) => {
        if (urls.has(source.url)) {
            context.addIssue({
                code: 'custom',
                message: 'Source URLs must be unique',
                path: ['sources', index, 'url'],
            });
        }
        urls.add(source.url);
    });
}

function validateRevisionCollections(
    content: {
        keyPoints: Array<{ key: string; sortOrder: number }>;
        sources: Array<{ url: string }>;
    },
    context: z.RefinementCtx,
) {
    validateUniqueKeys(
        content.keyPoints,
        context,
        ['keyPoints'],
        'Key point keys must be unique',
        'key',
    );
    validateUniqueKeys(
        content.keyPoints,
        context,
        ['keyPoints'],
        'Key point sort orders must be unique',
        'sortOrder',
    );
    validateUniqueKeys(
        content.sources,
        context,
        ['sources'],
        'Source URLs must be unique',
        'url',
    );
}

function validateUniqueKeys<T extends Record<string, unknown>>(
    items: T[],
    context: z.RefinementCtx,
    basePath: PropertyKey[],
    message: string,
    keyField: keyof T = 'key',
) {
    const keys = new Set<unknown>();
    items.forEach((item, index) => {
        const key = item[keyField];
        if (keys.has(key)) {
            context.addIssue({
                code: 'custom',
                message,
                path: [...basePath, index, String(keyField)],
            });
        }
        keys.add(key);
    });
}
