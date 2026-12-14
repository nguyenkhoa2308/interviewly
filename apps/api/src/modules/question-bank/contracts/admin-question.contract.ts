import { z } from 'zod';
import {
    catalogQuestionDifficultySchema,
    questionCategorySchema,
    questionExperienceLevelSchema,
} from './question-practice.contract';
import {
    questionKeyPointSchema,
    questionReviewStatusSchema,
    questionSourceReferenceSchema,
    semanticEvaluationRubricSchema,
} from './catalog-content.contract';
import { questionReviewEventSchema } from './question-review.contract';

const timestamp = z.string().datetime({ offset: true });
export const questionPublicationStatusSchema = z.enum([
    'DRAFT',
    'PUBLISHED',
    'ARCHIVED',
]);

export const adminQuestionListItemSchema = z
    .object({
        id: z.string().uuid(),
        externalKey: z.string().nullable(),
        content: z.string(),
        topic: z.string(),
        primaryTopic: z
            .object({ key: z.string(), name: z.string() })
            .nullable(),
        category: questionCategorySchema,
        difficulty: catalogQuestionDifficultySchema,
        targetRole: z.string(),
        experienceLevel: questionExperienceLevelSchema.nullable(),
        reviewStatus: questionReviewStatusSchema,
        publicationStatus: questionPublicationStatusSchema,
        contentVersion: z.number().int().min(1),
        rubricVersion: z.number().int().min(1),
        updatedAt: timestamp,
    })
    .strict();

export const adminQuestionDetailSchema = adminQuestionListItemSchema
    .extend({
        context: z.string().nullable(),
        referenceAnswer: z.string().nullable(),
        explanation: z.string().nullable(),
        evaluationRubric: semanticEvaluationRubricSchema.nullable(),
        approvedContentVersion: z.number().int().min(1).nullable(),
        approvedRubricVersion: z.number().int().min(1).nullable(),
        reviewedAt: timestamp.nullable(),
        verifiedAt: timestamp.nullable(),
        createdAt: timestamp,
        keyPoints: z.array(questionKeyPointSchema),
        sources: z.array(questionSourceReferenceSchema),
        reviewEvents: z.array(
            questionReviewEventSchema.extend({
                actor: z.object({
                    id: z.string().uuid(),
                    fullName: z.string(),
                }),
            }),
        ),
        revisions: z.array(
            z.object({
                id: z.string().uuid(),
                contentVersion: z.number().int().min(1),
                rubricVersion: z.number().int().min(1),
                reviewStatus: z.enum([
                    'BASELINE', 'DRAFT', 'IN_REVIEW', 'APPROVED',
                    'CHANGES_REQUESTED', 'REJECTED', 'PROMOTED',
                ]),
                reviewedAt: timestamp.nullable(),
                verifiedAt: timestamp.nullable(),
                createdAt: timestamp,
            }),
        ),
    })
    .strict();

export const adminReviewResultSchema = z
    .object({
        id: z.string().uuid(),
        reviewStatus: questionReviewStatusSchema,
        publicationStatus: questionPublicationStatusSchema,
        contentVersion: z.number().int().min(1),
        rubricVersion: z.number().int().min(1),
        approvedContentVersion: z.number().int().min(1).nullable(),
        approvedRubricVersion: z.number().int().min(1).nullable(),
        reviewedAt: timestamp.nullable(),
        verifiedAt: timestamp.nullable(),
    })
    .strict();
