import {
    practiceAttemptDomainSchema,
    publicQuestionDetailSchema,
    publishedQuestionSchema,
    questionBookmarkDomainSchema,
    questionDomainSchema,
} from './question-practice.contract';

const QUESTION_ID = '11111111-1111-4111-8111-111111111111';
const ATTEMPT_ID = '22222222-2222-4222-8222-222222222222';
const BOOKMARK_ID = '33333333-3333-4333-8333-333333333333';
const NOW = '2026-11-14T02:00:00.000Z';

const question = {
    id: QUESTION_ID,
    content: 'Giải thích cơ chế hoạt động của JavaScript event loop.',
    context: null,
    category: 'TECHNICAL' as const,
    topic: 'JavaScript',
    difficulty: 'MEDIUM' as const,
    targetRole: 'Frontend Developer',
    experienceLevel: 'MIDDLE' as const,
    publicationStatus: 'PUBLISHED' as const,
    createdAt: NOW,
    updatedAt: NOW,
};

const completedAttempt = {
    id: ATTEMPT_ID,
    questionId: QUESTION_ID,
    status: 'COMPLETED' as const,
    answerText: 'Event loop điều phối call stack và các task queue.',
    evaluation: {
        schemaVersion: 1 as const,
        summary: 'Câu trả lời đúng trọng tâm nhưng cần thêm ví dụ.',
        strengths: ['Giải thích đúng vai trò của call stack.'],
        improvements: [
            {
                area: 'Ví dụ',
                suggestion: 'Minh họa thứ tự microtask và macrotask.',
            },
        ],
        sampleAnswer: null,
    },
    evaluationVersion: 'practice-evaluation-v1',
    score: 7.5,
    failureCode: null,
    evaluationAttemptCount: 1,
    submittedAt: NOW,
    processingAt: NOW,
    completedAt: NOW,
    createdAt: NOW,
    updatedAt: NOW,
};

describe('question and practice domain contracts', () => {
    it('accepts canonical and published question representations', () => {
        expect(questionDomainSchema.parse(question)).toEqual(question);
        expect(publishedQuestionSchema.parse(question)).toEqual(question);
    });

    it('keeps reference answers detail-only and rejects internal metadata', () => {
        const publicQuestion = {
            ...question,
            isBookmarked: false,
        };
        delete (publicQuestion as Partial<typeof question>).publicationStatus;

        expect(
            publicQuestionDetailSchema.parse({
                ...publicQuestion,
                referenceAnswer:
                    'Event loop điều phối call stack và task queues.',
            }),
        ).toEqual(
            expect.objectContaining({
                referenceAnswer:
                    'Event loop điều phối call stack và task queues.',
            }),
        );
        expect(
            publicQuestionDetailSchema.parse({
                ...publicQuestion,
                referenceAnswer: null,
            }).referenceAnswer,
        ).toBeNull();
        expect(() =>
            publicQuestionDetailSchema.parse({
                ...publicQuestion,
                referenceAnswer: 'Event loop điều phối task queues.',
                evaluationRubric: { rubricVersion: 1 },
            }),
        ).toThrow();
    });

    it('rejects unpublished questions from the published representation', () => {
        expect(() =>
            publishedQuestionSchema.parse({
                ...question,
                publicationStatus: 'DRAFT',
            }),
        ).toThrow();
    });

    it('rejects unsupported statuses and catalog difficulty', () => {
        expect(() =>
            questionDomainSchema.parse({
                ...question,
                publicationStatus: 'DELETED',
            }),
        ).toThrow();
        expect(() =>
            questionDomainSchema.parse({ ...question, difficulty: 'ADAPTIVE' }),
        ).toThrow();
        expect(() =>
            practiceAttemptDomainSchema.parse({
                ...completedAttempt,
                status: 'CANCELLED',
            }),
        ).toThrow();
    });

    it('preserves nullable question and draft-attempt fields', () => {
        expect(
            questionDomainSchema.parse({
                ...question,
                context: null,
                experienceLevel: null,
            }),
        ).toBeDefined();

        expect(
            practiceAttemptDomainSchema.parse({
                ...completedAttempt,
                status: 'DRAFT',
                answerText: null,
                evaluation: null,
                score: null,
                failureCode: null,
                submittedAt: null,
                processingAt: null,
                completedAt: null,
                evaluationAttemptCount: 0,
            }),
        ).toBeDefined();
    });

    it('accepts completed attempts and preserves a legitimate zero score', () => {
        expect(
            practiceAttemptDomainSchema.parse({
                ...completedAttempt,
                score: 0,
            }).score,
        ).toBe(0);
    });

    it('keeps legacy attempts valid and accepts nullable question version snapshots', () => {
        expect(
            practiceAttemptDomainSchema.parse(completedAttempt),
        ).toBeDefined();
        expect(
            practiceAttemptDomainSchema.parse({
                ...completedAttempt,
                questionContentVersion: 2,
                questionRubricVersion: 1,
            }),
        ).toEqual(
            expect.objectContaining({
                questionContentVersion: 2,
                questionRubricVersion: 1,
            }),
        );
        expect(() =>
            practiceAttemptDomainSchema.parse({
                ...completedAttempt,
                questionContentVersion: 0,
            }),
        ).toThrow();
    });

    it('rejects invalid score ranges and inconsistent lifecycle fields', () => {
        expect(() =>
            practiceAttemptDomainSchema.parse({
                ...completedAttempt,
                score: 10.01,
            }),
        ).toThrow();
        expect(() =>
            practiceAttemptDomainSchema.parse({
                ...completedAttempt,
                status: 'FAILED',
                failureCode: null,
            }),
        ).toThrow();
    });

    it('excludes ownership identifiers from public contracts', () => {
        expect(() =>
            questionBookmarkDomainSchema.parse({
                id: BOOKMARK_ID,
                questionId: QUESTION_ID,
                createdAt: NOW,
                userId: ATTEMPT_ID,
            }),
        ).toThrow();
        expect(() =>
            practiceAttemptDomainSchema.parse({
                ...completedAttempt,
                userId: ATTEMPT_ID,
            }),
        ).toThrow();
    });
});
