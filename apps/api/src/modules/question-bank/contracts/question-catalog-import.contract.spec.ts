import { questionCatalogImportBatchSchema } from './question-catalog-import.contract';

export const importQuestionFixture = {
    externalKey: 'javascript.runtime.event-loop.001',
    content:
        'Explain how the JavaScript event loop schedules tasks and microtasks.',
    context: null,
    referenceAnswer:
        'The event loop drains microtasks after the current task before selecting another task.',
    explanation: 'Tasks and microtasks use distinct queues and ordering rules.',
    category: 'TECHNICAL' as const,
    topic: 'JavaScript Runtime',
    primaryTopicKey: 'javascript.runtime',
    difficulty: 'MEDIUM' as const,
    targetRole: 'Frontend Developer',
    experienceLevel: 'MIDDLE' as const,
    evaluationRubric: {
        schemaVersion: 1 as const,
        rubricVersion: 1,
        evaluationMode: 'SEMANTIC_EVIDENCE' as const,
        instructions:
            'Evaluate reasoning and accept technically equivalent explanations.',
        criteria: [
            {
                key: 'ordering',
                description: 'Explains ordering correctly.',
                weight: 100,
                expectedEvidence: ['Distinguishes tasks from microtasks.'],
                missingEvidenceGuidance: 'Missing ordering is incomplete.',
                incorrectEvidenceGuidance: 'Reversed ordering is incorrect.',
                misconceptionIndicators: [],
                acceptableAlternatives: [
                    'A correct traced example is acceptable.',
                ],
            },
        ],
    },
    keyPoints: [
        {
            key: 'task-order',
            description: 'Explains task and microtask ordering.',
            sortOrder: 0,
            isRequired: true,
        },
    ],
    sources: [
        {
            url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Event_loop',
            title: 'JavaScript execution model',
            publisher: 'MDN',
            sourceType: 'OFFICIAL_DOCUMENTATION',
            license: 'CC BY-SA',
            accessedAt: '2026-11-15T00:00:00.000Z',
        },
    ],
};
export const importBatchFixture = {
    schemaVersion: 1 as const,
    topics: [
        {
            key: 'javascript.runtime',
            name: 'JavaScript Runtime',
            parentKey: null,
            sortOrder: 0,
            isActive: true,
        },
    ],
    questions: [importQuestionFixture],
};

describe('question catalog import contract', () => {
    it('accepts valid curated input without database-managed state', () =>
        expect(
            questionCatalogImportBatchSchema.parse(importBatchFixture)
                .questions,
        ).toHaveLength(1));
    it('rejects empty content and invalid rubric weights', () =>
        expect(() =>
            questionCatalogImportBatchSchema.parse({
                ...importBatchFixture,
                questions: [
                    {
                        ...importQuestionFixture,
                        content: '',
                        evaluationRubric: {
                            ...importQuestionFixture.evaluationRubric,
                            criteria: [
                                {
                                    ...importQuestionFixture.evaluationRubric
                                        .criteria[0],
                                    weight: 90,
                                },
                            ],
                        },
                    },
                ],
            }),
        ).toThrow());
    it('rejects duplicate external keys and criterion keys', () => {
        expect(() =>
            questionCatalogImportBatchSchema.parse({
                ...importBatchFixture,
                questions: [importQuestionFixture, importQuestionFixture],
            }),
        ).toThrow(/Duplicate externalKey/);
        expect(() =>
            questionCatalogImportBatchSchema.parse({
                ...importBatchFixture,
                questions: [
                    {
                        ...importQuestionFixture,
                        evaluationRubric: {
                            ...importQuestionFixture.evaluationRubric,
                            criteria: [
                                importQuestionFixture.evaluationRubric
                                    .criteria[0],
                                importQuestionFixture.evaluationRubric
                                    .criteria[0],
                            ],
                        },
                    },
                ],
            }),
        ).toThrow(/unique/i);
    });
});
