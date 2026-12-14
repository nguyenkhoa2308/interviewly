import { z } from 'zod';

const isoTimestampSchema = z.string().datetime({ offset: true });
const nullableTimestampSchema = isoTimestampSchema.nullable();
const requiredText = (max: number) => z.string().trim().min(1).max(max);

export const questionCategories = [
    'GENERAL',
    'TECHNICAL',
    'BEHAVIORAL',
    'CODING',
    'SYSTEM_DESIGN',
    'PROJECT_EXPERIENCE',
] as const;

export const questionPublicationStatuses = [
    'DRAFT',
    'PUBLISHED',
    'ARCHIVED',
] as const;

export const practiceAttemptStatuses = [
    'DRAFT',
    'EVALUATING',
    'COMPLETED',
    'FAILED',
] as const;

export const questionCategorySchema = z.enum(questionCategories);
export const questionPublicationStatusSchema = z.enum(
    questionPublicationStatuses,
);
export const practiceAttemptStatusSchema = z.enum(practiceAttemptStatuses);
export const catalogQuestionDifficultySchema = z.enum([
    'EASY',
    'MEDIUM',
    'HARD',
]);
export const questionExperienceLevelSchema = z.enum([
    'INTERN',
    'FRESHER',
    'JUNIOR',
    'MIDDLE',
    'SENIOR',
    'LEAD',
]);

export const questionDomainSchema = z
    .object({
        id: z.string().uuid(),
        content: requiredText(5_000),
        context: requiredText(10_000).nullable(),
        category: questionCategorySchema,
        topic: requiredText(150),
        difficulty: catalogQuestionDifficultySchema,
        targetRole: requiredText(150),
        experienceLevel: questionExperienceLevelSchema.nullable(),
        publicationStatus: questionPublicationStatusSchema,
        createdAt: isoTimestampSchema,
        updatedAt: isoTimestampSchema,
    })
    .strict();

export const publishedQuestionSchema = questionDomainSchema.extend({
    publicationStatus: z.literal('PUBLISHED'),
});

export const publicQuestionSchema = questionDomainSchema
    .omit({ publicationStatus: true })
    .extend({ isBookmarked: z.boolean() })
    .strict();

export const publicQuestionDetailSchema = publicQuestionSchema
    .extend({
        referenceAnswer: requiredText(10_000).nullable(),
        technologies: z.array(requiredText(150)).optional(),
    })
    .strict();

export const questionBookmarkDomainSchema = z
    .object({
        id: z.string().uuid(),
        questionId: z.string().uuid(),
        createdAt: isoTimestampSchema,
    })
    .strict();

export const bookmarkedQuestionSchema = z
    .object({
        bookmarkId: z.string().uuid(),
        bookmarkedAt: isoTimestampSchema,
        practice: z
            .object({
                practiced: z.boolean(),
                latestScore: z.number().min(0).max(10).nullable(),
            })
            .strict(),
        question: publicQuestionSchema,
    })
    .strict();

export const questionBankSummarySchema = z
    .object({
        totalQuestions: z.number().int().nonnegative(),
        bookmarkedQuestions: z.number().int().nonnegative(),
        featuredCategories: z
            .array(
                z
                    .object({
                        key: requiredText(150),
                        label: requiredText(150),
                        count: z.number().int().nonnegative(),
                    })
                    .strict(),
            )
            .max(5),
    })
    .strict();

const questionFilterOptionSchema = z
    .object({
        value: requiredText(180),
        label: requiredText(180),
    })
    .strict();

export const questionFilterOptionsSchema = z
    .object({
        technologies: z.array(questionFilterOptionSchema).max(500),
        topics: z.array(questionFilterOptionSchema).max(1_000),
        targetRoles: z.array(questionFilterOptionSchema).max(500),
    })
    .strict();

export const practiceEvaluationResultSchema = z
    .object({
        schemaVersion: z.literal(1),
        summary: requiredText(2_000),
        strengths: z.array(requiredText(500)).max(8),
        improvements: z
            .array(
                z
                    .object({
                        area: requiredText(200),
                        suggestion: requiredText(1_000),
                    })
                    .strict(),
            )
            .min(1)
            .max(8),
        sampleAnswer: requiredText(5_000).nullable(),
    })
    .strict();

export const practiceAttemptDomainSchema = z
    .object({
        id: z.string().uuid(),
        questionId: z.string().uuid(),
        questionRevisionId: z.string().uuid().nullable().optional(),
        status: practiceAttemptStatusSchema,
        answerText: requiredText(10_000).nullable(),
        evaluation: practiceEvaluationResultSchema.nullable(),
        evaluationVersion: requiredText(50),
        questionContentVersion: z.number().int().min(1).nullable().optional(),
        questionRubricVersion: z.number().int().min(1).nullable().optional(),
        score: z.number().min(0).max(10).nullable(),
        failureCode: requiredText(100).nullable(),
        evaluationAttemptCount: z.number().int().nonnegative(),
        submittedAt: nullableTimestampSchema,
        processingAt: nullableTimestampSchema,
        completedAt: nullableTimestampSchema,
        createdAt: isoTimestampSchema,
        updatedAt: isoTimestampSchema,
    })
    .strict()
    .superRefine((attempt, context) => {
        const issue = (message: string) =>
            context.addIssue({ code: 'custom', message, path: ['status'] });

        if (
            attempt.status === 'DRAFT' &&
            (attempt.submittedAt !== null ||
                attempt.processingAt !== null ||
                attempt.completedAt !== null ||
                attempt.evaluation !== null ||
                attempt.score !== null ||
                attempt.failureCode !== null)
        ) {
            issue(
                'DRAFT attempts cannot contain submission or evaluation state',
            );
        }

        if (
            attempt.status === 'EVALUATING' &&
            (attempt.answerText === null ||
                attempt.submittedAt === null ||
                attempt.processingAt === null ||
                attempt.completedAt !== null ||
                attempt.evaluation !== null ||
                attempt.score !== null ||
                attempt.failureCode !== null)
        ) {
            issue(
                'EVALUATING attempts require an answer and active processing state',
            );
        }

        if (
            attempt.status === 'COMPLETED' &&
            (attempt.answerText === null ||
                attempt.submittedAt === null ||
                attempt.completedAt === null ||
                attempt.evaluation === null ||
                attempt.score === null ||
                attempt.failureCode !== null)
        ) {
            issue(
                'COMPLETED attempts require an answer and completed evaluation',
            );
        }

        if (
            attempt.status === 'FAILED' &&
            (attempt.answerText === null ||
                attempt.submittedAt === null ||
                attempt.completedAt === null ||
                attempt.evaluation !== null ||
                attempt.score !== null ||
                attempt.failureCode === null)
        ) {
            issue(
                'FAILED attempts require an answer, completion time and failure code',
            );
        }
    });

export type QuestionDomain = z.infer<typeof questionDomainSchema>;
export type PublishedQuestion = z.infer<typeof publishedQuestionSchema>;
export type PublicQuestion = z.infer<typeof publicQuestionSchema>;
export type PublicQuestionDetail = z.infer<typeof publicQuestionDetailSchema>;
export type QuestionBookmarkDomain = z.infer<
    typeof questionBookmarkDomainSchema
>;
export type BookmarkedQuestion = z.infer<typeof bookmarkedQuestionSchema>;
export type QuestionBankSummary = z.infer<typeof questionBankSummarySchema>;
export type PracticeEvaluationResult = z.infer<
    typeof practiceEvaluationResultSchema
>;
export type PracticeAttemptDomain = z.infer<typeof practiceAttemptDomainSchema>;
