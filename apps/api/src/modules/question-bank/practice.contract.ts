import { z } from 'zod';
import { semanticEvaluationRubricSchema } from './contracts/catalog-content.contract';
import {
    practiceEvaluationResultSchema,
    questionCategorySchema,
    catalogQuestionDifficultySchema,
} from './contracts/question-practice.contract';
import { practiceTopicGroupKeys } from './practice-topic-groups';
import { questionTechnologies } from './question-technology-facets';
import { QuestionListSort } from './dto/list-questions-query.dto';

export const practiceQuestionSchema = z.strictObject({
    content: z.string().min(1),
    context: z.string().nullable(),
    category: questionCategorySchema,
    difficulty: catalogQuestionDifficultySchema,
    topic: z.string().min(1),
    contentVersion: z.number().int().positive(),
    rubricVersion: z.number().int().positive(),
});

export const practiceSnapshotSchema = practiceQuestionSchema.extend({
    schemaVersion: z.literal(1),
    technologyKey: z
        .string()
        .regex(/^[a-z0-9-]{1,50}$/)
        .nullable()
        .optional(),
    publicationStatus: z.enum(['DRAFT', 'PUBLISHED']),
    referenceAnswer: z.string().nullable(),
    evaluationRubric: semanticEvaluationRubricSchema.nullable(),
    keyPoints: z.array(
        z.strictObject({
            description: z.string().min(1),
            isRequired: z.boolean(),
        }),
    ),
});

export const PRACTICE_ROUND_SIZE = 5;
export const PRACTICE_ROUND_LIMIT = 10;
export const practiceRoundQuerySchema = z
    .strictObject({
        mode: z.literal('topic').optional(),
        sort: z.enum(QuestionListSort).optional(),
        search: z.string().trim().min(1).max(100).optional(),
        topic: z.string().trim().min(1).max(150).optional(),
        topics: z
            .preprocess(
                (value) => (typeof value === 'string' ? [value] : value),
                z.array(z.string().trim().min(1).max(150)).min(1).max(50),
            )
            .optional(),
        topicGroup: z.enum(practiceTopicGroupKeys).optional(),
        technologies: z
            .preprocess(
                (value) => (typeof value === 'string' ? [value] : value),
                z
                    .array(
                        z.enum(questionTechnologies.map(({ value }) => value)),
                    )
                    .min(1)
                    .max(questionTechnologies.length),
            )
            .optional(),
        difficulty: catalogQuestionDifficultySchema.optional(),
        saved: z.literal('true').optional(),
        practiced: z.enum(['true', 'false']).optional(),
        size: z.enum(['1', '3', '5', '10']).transform(Number).optional(),
        firstQuestionId: z.uuidv4().optional(),
    })
    .refine(
        ({ mode, size, saved, topics, search }) =>
            mode === 'topic'
                ? size === undefined && saved === undefined && topics === undefined
                : search === undefined,
    );
export const practiceTopicRoundSchema = z.strictObject({
    items: z.array(
        practiceQuestionSchema
            .pick({ content: true, topic: true })
            .extend({ id: z.uuid() }),
    ),
});
export const practiceRoundSchema = practiceTopicRoundSchema.extend({
    items: practiceTopicRoundSchema.shape.items.max(PRACTICE_ROUND_LIMIT),
});

export const practiceSubmitSchema = z.strictObject({
    attemptId: z.uuidv4(),
    questionId: z.uuidv4(),
    contentVersion: z.number().int().positive(),
    rubricVersion: z.number().int().positive(),
    answer: z.string().trim().min(1).max(10_000),
});
export const practiceHistoryQuerySchema = z.strictObject({
    page: z.coerce.number().int().min(1).max(100_000).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
    days: z.enum(['7', '30', '90']).transform(Number).optional(),
    status: z.enum(['DRAFT', 'EVALUATING', 'COMPLETED', 'FAILED']).optional(),
    search: z.string().trim().max(120).optional(),
});
export const practiceDeleteSchema = z.discriminatedUnion('scope', [
    z.strictObject({
        scope: z.literal('selected'),
        ids: z.array(z.uuidv4()).min(1).max(50),
    }),
    z.strictObject({ scope: z.literal('all') }),
]);
export const practiceStatsQuerySchema = z.strictObject({
    days: z.enum(['7', '30', '90']).default('7').transform(Number),
});
export const practiceFeedbackSchema = practiceEvaluationResultSchema.omit({
    sampleAnswer: true,
});
export const practiceAiResultSchema = z.strictObject({
    score: z.number().min(0).max(10),
    feedback: practiceFeedbackSchema,
});
