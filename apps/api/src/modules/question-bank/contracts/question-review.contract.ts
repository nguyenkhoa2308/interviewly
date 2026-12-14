import { z } from 'zod';
import { questionReviewStatusSchema } from './catalog-content.contract';

export const questionReviewActions = [
    'START_REVIEW',
    'APPROVE',
    'REQUEST_CHANGES',
    'REJECT',
    'REOPEN',
] as const;
export const questionReviewActionSchema = z.enum(questionReviewActions);
export const questionReviewTargetSchema = z.enum(['QUESTION', 'REVISION']);
export const questionRevisionReviewActions = [
    'START_REVIEW',
    'APPROVE',
    'REQUEST_CHANGES',
    'REJECT',
    'RESUBMIT',
] as const;
export const questionRevisionReviewActionSchema = z.enum(
    questionRevisionReviewActions,
);

export const questionReviewCommandSchema = z
    .object({
        action: questionReviewActionSchema,
        expectedContentVersion: z.number().int().min(1),
        expectedRubricVersion: z.number().int().min(1),
        reason: z.string().trim().min(1).max(2_000).optional(),
    })
    .strict()
    .superRefine((command, context) => {
        if (
            ['REQUEST_CHANGES', 'REJECT'].includes(command.action) &&
            !command.reason
        )
            context.addIssue({
                code: 'custom',
                path: ['reason'],
                message: 'A reason is required for this review action',
            });
    });

export const questionApprovalBindingSchema = z
    .object({
        reviewStatus: z.literal('APPROVED'),
        contentVersion: z.number().int().min(1),
        rubricVersion: z.number().int().min(1),
        approvedContentVersion: z.number().int().min(1),
        approvedRubricVersion: z.number().int().min(1),
    })
    .strict()
    .superRefine((binding, context) => {
        if (binding.contentVersion !== binding.approvedContentVersion)
            context.addIssue({
                code: 'custom',
                path: ['approvedContentVersion'],
                message: 'Approved content version must match current content',
            });
        if (binding.rubricVersion !== binding.approvedRubricVersion)
            context.addIssue({
                code: 'custom',
                path: ['approvedRubricVersion'],
                message: 'Approved rubric version must match current rubric',
            });
    });

export const questionReviewEventSchema = z
    .object({
        id: z.string().uuid(),
        questionId: z.string().uuid(),
        actorUserId: z.string().uuid(),
        target: questionReviewTargetSchema.default('QUESTION'),
        revisionId: z.string().uuid().nullable().default(null),
        action: questionReviewActionSchema.nullable().default(null),
        revisionAction: questionRevisionReviewActionSchema.nullable().default(null),
        revisionVersion: z.number().int().min(1).nullable().default(null),
        previousStatus: questionReviewStatusSchema,
        newStatus: questionReviewStatusSchema,
        contentVersion: z.number().int().min(1),
        rubricVersion: z.number().int().min(1),
        reason: z.string().trim().min(1).max(2_000).nullable(),
        createdAt: z.string().datetime({ offset: true }),
    })
    .strict()
    .superRefine((event, context) => {
        const questionTargetIsValid =
            event.target === 'QUESTION' &&
            event.revisionId === null &&
            event.revisionAction === null &&
            event.revisionVersion === null &&
            event.action !== null;
        const revisionTargetIsValid =
            event.target === 'REVISION' &&
            event.revisionId !== null &&
            event.revisionAction !== null &&
            event.revisionVersion !== null &&
            event.action === null;
        if (!questionTargetIsValid && !revisionTargetIsValid)
            context.addIssue({
                code: 'custom',
                path: ['target'],
                message: 'Review event fields must match exactly one target type',
            });
    });

export const questionReviewTransitions = {
    START_REVIEW: ['DRAFT', 'IN_REVIEW'],
    APPROVE: ['IN_REVIEW', 'APPROVED'],
    REQUEST_CHANGES: ['IN_REVIEW', 'CHANGES_REQUESTED'],
    REJECT: ['IN_REVIEW', 'REJECTED'],
    REOPEN_CHANGES_REQUESTED: ['CHANGES_REQUESTED', 'IN_REVIEW'],
    REOPEN_REJECTED: ['REJECTED', 'IN_REVIEW'],
} as const;

export function isValidQuestionReviewTransition(
    action: z.infer<typeof questionReviewActionSchema>,
    previous: z.infer<typeof questionReviewStatusSchema>,
    next: z.infer<typeof questionReviewStatusSchema>,
) {
    if (action === 'REOPEN')
        return (
            (previous === 'CHANGES_REQUESTED' || previous === 'REJECTED') &&
            next === 'IN_REVIEW'
        );
    const transition = questionReviewTransitions[action];
    return transition[0] === previous && transition[1] === next;
}

export type QuestionReviewCommand = z.infer<typeof questionReviewCommandSchema>;
