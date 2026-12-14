import { z } from 'zod';
import {
    questionKeyPointSchema,
    questionSourceReferenceSchema,
    questionTopicSchema,
    semanticEvaluationRubricSchema,
} from './catalog-content.contract';
import {
    catalogQuestionDifficultySchema,
    questionCategorySchema,
    questionExperienceLevelSchema,
} from './question-practice.contract';

const stableKey = z
    .string()
    .trim()
    .min(3)
    .max(180)
    .regex(/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/);
const text = (max: number) => z.string().trim().min(1).max(max);

export const questionCatalogImportQuestionSchema = z
    .object({
        externalKey: stableKey,
        content: text(5_000),
        context: text(10_000).nullable().default(null),
        referenceAnswer: text(10_000),
        explanation: text(20_000),
        category: questionCategorySchema,
        topic: text(150),
        primaryTopicKey: stableKey,
        difficulty: catalogQuestionDifficultySchema,
        targetRole: text(150),
        experienceLevel: questionExperienceLevelSchema.nullable().default(null),
        evaluationRubric: semanticEvaluationRubricSchema,
        keyPoints: z.array(questionKeyPointSchema).min(1).max(30),
        sources: z.array(questionSourceReferenceSchema).min(1).max(30),
    })
    .strict()
    .superRefine((question, context) => {
        const keys = new Set<string>();
        const orders = new Set<number>();
        question.keyPoints.forEach((point, index) => {
            if (keys.has(point.key))
                context.addIssue({
                    code: 'custom',
                    path: ['keyPoints', index, 'key'],
                    message: 'Key point keys must be unique',
                });
            if (orders.has(point.sortOrder))
                context.addIssue({
                    code: 'custom',
                    path: ['keyPoints', index, 'sortOrder'],
                    message: 'Key point sort orders must be unique',
                });
            keys.add(point.key);
            orders.add(point.sortOrder);
        });
        const urls = new Set<string>();
        question.sources.forEach((source, index) => {
            if (urls.has(source.url))
                context.addIssue({
                    code: 'custom',
                    path: ['sources', index, 'url'],
                    message: 'Source URLs must be unique',
                });
            urls.add(source.url);
        });
    });

export const questionCatalogImportBatchSchema = z
    .object({
        schemaVersion: z.literal(1),
        topics: z.array(questionTopicSchema).default([]),
        questions: z.array(questionCatalogImportQuestionSchema).min(1),
    })
    .strict()
    .superRefine((batch, context) => {
        for (const [field, items, key] of [
            ['topics', batch.topics, 'key'],
            ['questions', batch.questions, 'externalKey'],
        ] as const) {
            const seen = new Set<string>();
            items.forEach((item, index) => {
                const value = item[key as keyof typeof item] as string;
                if (seen.has(value))
                    context.addIssue({
                        code: 'custom',
                        path: [field, index, key],
                        message: `Duplicate ${key}: ${value}`,
                    });
                seen.add(value);
            });
        }
    });

export type QuestionCatalogImportBatch = z.infer<
    typeof questionCatalogImportBatchSchema
>;
export type QuestionCatalogImportQuestion = z.infer<
    typeof questionCatalogImportQuestionSchema
>;
