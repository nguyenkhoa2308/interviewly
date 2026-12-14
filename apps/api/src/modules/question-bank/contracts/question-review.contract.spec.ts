import {
    isValidQuestionReviewTransition,
    questionApprovalBindingSchema,
    questionReviewCommandSchema,
    questionRevisionReviewActionSchema,
} from './question-review.contract';

describe('question review contracts', () => {
    it.each([
        ['START_REVIEW', 'DRAFT', 'IN_REVIEW'],
        ['APPROVE', 'IN_REVIEW', 'APPROVED'],
        ['REQUEST_CHANGES', 'IN_REVIEW', 'CHANGES_REQUESTED'],
        ['REJECT', 'IN_REVIEW', 'REJECTED'],
        ['REOPEN', 'CHANGES_REQUESTED', 'IN_REVIEW'],
        ['REOPEN', 'REJECTED', 'IN_REVIEW'],
    ] as const)('accepts %s: %s -> %s', (action, previous, next) => {
        expect(isValidQuestionReviewTransition(action, previous, next)).toBe(
            true,
        );
    });

    it.each([
        ['APPROVE', 'DRAFT', 'APPROVED'],
        ['START_REVIEW', 'REJECTED', 'IN_REVIEW'],
        ['REOPEN', 'DRAFT', 'IN_REVIEW'],
        ['REJECT', 'APPROVED', 'REJECTED'],
    ] as const)('rejects %s: %s -> %s', (action, previous, next) => {
        expect(isValidQuestionReviewTransition(action, previous, next)).toBe(
            false,
        );
    });

    it.each(['REQUEST_CHANGES', 'REJECT'] as const)(
        'requires a reason for %s',
        (action) => {
            expect(() =>
                questionReviewCommandSchema.parse({
                    action,
                    expectedContentVersion: 1,
                    expectedRubricVersion: 1,
                }),
            ).toThrow(/reason/i);
        },
    );

    it('rejects actor spoofing and stale approval versions', () => {
        expect(() =>
            questionReviewCommandSchema.parse({
                action: 'APPROVE',
                expectedContentVersion: 1,
                expectedRubricVersion: 1,
                actorUserId: '11111111-1111-4111-8111-111111111111',
            }),
        ).toThrow();
        expect(() =>
            questionApprovalBindingSchema.parse({
                reviewStatus: 'APPROVED',
                contentVersion: 2,
                rubricVersion: 1,
                approvedContentVersion: 1,
                approvedRubricVersion: 1,
            }),
        ).toThrow(/approved content version/i);
    });

    it('keeps RESUBMIT revision-only', () => {
        expect(questionRevisionReviewActionSchema.parse('RESUBMIT')).toBe(
            'RESUBMIT',
        );
        expect(() =>
            questionReviewCommandSchema.parse({
                action: 'RESUBMIT',
                expectedContentVersion: 1,
                expectedRubricVersion: 1,
            }),
        ).toThrow();
    });
});
