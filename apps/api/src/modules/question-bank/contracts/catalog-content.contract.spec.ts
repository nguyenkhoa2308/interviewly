import {
    createQuestionRevisionProposalSchema,
    editQuestionRevisionProposalSchema,
    publicationReadyQuestionSchema,
    questionCatalogBatchSchema,
    questionRevisionApprovalBindingSchema,
    questionRevisionSnapshotSchema,
    semanticEvaluationRubricSchema,
} from './catalog-content.contract';

const NOW = '2026-11-14T10:00:00.000Z';
const QUESTION_ID = '11111111-1111-4111-8111-111111111111';
const REVISION_ID = '22222222-2222-4222-8222-222222222222';

const rubric = {
    schemaVersion: 1 as const,
    rubricVersion: 1,
    evaluationMode: 'SEMANTIC_EVIDENCE' as const,
    instructions:
        'Evaluate conceptual correctness, reasoning and completeness. Accept equivalent wording and valid alternative approaches.',
    criteria: [
        {
            key: 'event-loop-model',
            description: 'Explains how the event loop coordinates work.',
            weight: 60,
            expectedEvidence: [
                'Connects the call stack with queued asynchronous callbacks.',
            ],
            missingEvidenceGuidance:
                'Treat an omitted queue distinction as incomplete evidence.',
            incorrectEvidenceGuidance:
                'Treat a claim that JavaScript executes every callback concurrently as a factual misconception.',
            misconceptionIndicators: [
                {
                    key: 'callbacks-run-in-parallel',
                    description:
                        'Claims callbacks on the JavaScript thread execute in parallel.',
                    severity: 'MAJOR' as const,
                },
            ],
            acceptableAlternatives: [
                'May explain the same mechanism with a concrete timer and promise trace.',
            ],
        },
        {
            key: 'microtask-ordering',
            description: 'Reasons about microtask ordering.',
            weight: 40,
            expectedEvidence: ['Explains when microtasks are drained.'],
            missingEvidenceGuidance:
                'Missing ordering detail reduces completeness only.',
            incorrectEvidenceGuidance:
                'Reversing task and microtask ordering is factually incorrect.',
            misconceptionIndicators: [],
            acceptableAlternatives: [],
        },
    ],
};

const content = {
    externalKey: 'javascript.runtime.event-loop.001',
    content: 'Explain the JavaScript event loop.',
    context: null,
    referenceAnswer: 'The event loop coordinates the stack and task queues.',
    explanation:
        'A complete explanation distinguishes the stack, tasks and microtasks.',
    category: 'TECHNICAL' as const,
    topic: 'JavaScript Event Loop',
    primaryTopicKey: 'javascript.runtime',
    difficulty: 'MEDIUM' as const,
    targetRole: 'Frontend Developer',
    experienceLevel: 'MIDDLE' as const,
    reviewStatus: 'APPROVED' as const,
    contentVersion: 1,
    rubricVersion: 1,
    evaluationRubric: rubric,
    keyPoints: [
        {
            key: 'stack-and-queues',
            description: 'Explains the call stack and queues.',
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
            license: 'CC BY-SA 2.5',
            accessedAt: NOW,
        },
    ],
    reviewedAt: NOW,
    verifiedAt: NOW,
};

const approvedContent = {
    ...content,
    approvedContentVersion: content.contentVersion,
    approvedRubricVersion: content.rubricVersion,
};

describe('catalog content contracts', () => {
    it('accepts a semantic, evidence-based publication rubric', () => {
        expect(semanticEvaluationRubricSchema.parse(rubric)).toEqual(rubric);
        expect(publicationReadyQuestionSchema.parse(approvedContent)).toEqual(
            approvedContent,
        );
    });

    it('rejects rubric weights that do not total 100', () => {
        expect(() =>
            semanticEvaluationRubricSchema.parse({
                ...rubric,
                criteria: rubric.criteria.map((criterion) => ({
                    ...criterion,
                    weight: 20,
                })),
            }),
        ).toThrow(/weights must total 100/i);
    });

    it('rejects publication content missing answer, rubric or sources', () => {
        expect(() =>
            publicationReadyQuestionSchema.parse({
                ...approvedContent,
                referenceAnswer: null,
                sources: [],
            }),
        ).toThrow();
    });

    it('rejects stale approval version bindings', () => {
        expect(() =>
            publicationReadyQuestionSchema.parse({
                ...approvedContent,
                approvedContentVersion: content.contentVersion + 1,
            }),
        ).toThrow(/approved content version/i);
        expect(() =>
            publicationReadyQuestionSchema.parse({
                ...approvedContent,
                approvedRubricVersion: content.rubricVersion + 1,
            }),
        ).toThrow(/approved rubric version/i);
    });

    it('rejects duplicate external keys and invalid topic references', () => {
        expect(() =>
            questionCatalogBatchSchema.parse({
                topics: [
                    {
                        key: 'javascript',
                        name: 'JavaScript',
                        parentKey: null,
                        sortOrder: 0,
                        isActive: true,
                    },
                ],
                questions: [content, content],
            }),
        ).toThrow(/external keys must be unique/i);

        expect(() =>
            questionCatalogBatchSchema.parse({
                topics: [],
                questions: [content],
            }),
        ).toThrow(/topic key does not exist/i);
    });

    it('requires each revision to carry a complete independent snapshot', () => {
        const { reviewStatus: _reviewStatus, ...snapshotContent } = content;
        const revision = {
            id: REVISION_ID,
            questionId: QUESTION_ID,
            ...snapshotContent,
            kind: 'PROPOSAL' as const,
            status: 'IN_REVIEW' as const,
            revisionNumber: 1,
            baseContentVersion: 1,
            baseRubricVersion: 1,
            revisionVersion: 2,
            approvedRevisionVersion: null,
            createdByUserId: QUESTION_ID,
            updatedByUserId: QUESTION_ID,
            promotedAt: null,
            createdAt: NOW,
            updatedAt: NOW,
        };
        expect(questionRevisionSnapshotSchema.parse(revision)).toEqual(
            revision,
        );
        const { sources: _sources, ...withoutSources } = revision;
        expect(() =>
            questionRevisionSnapshotSchema.parse(withoutSources),
        ).toThrow();
    });

    it('validates future proposal commands without trusting actor or approval input', () => {
        const {
            reviewStatus: _reviewStatus,
            contentVersion: _contentVersion,
            rubricVersion: _rubricVersion,
            reviewedAt: _reviewedAt,
            verifiedAt: _verifiedAt,
            ...editable
        } = content;
        expect(
            createQuestionRevisionProposalSchema.parse({
                ...editable,
                expectedBaseContentVersion: 1,
                expectedBaseRubricVersion: 1,
            }),
        ).toBeDefined();
        expect(() =>
            editQuestionRevisionProposalSchema.parse({
                ...editable,
                expectedRevisionVersion: 1,
                actorUserId: QUESTION_ID,
            }),
        ).toThrow();
        expect(() =>
            questionRevisionApprovalBindingSchema.parse({
                status: 'APPROVED',
                revisionVersion: 2,
                approvedRevisionVersion: 1,
            }),
        ).toThrow(/approved revision version/i);
    });

    it('keeps missing evidence separate from factual misconceptions', () => {
        const criterion =
            semanticEvaluationRubricSchema.parse(rubric).criteria[0];
        expect(criterion.missingEvidenceGuidance).not.toEqual(
            criterion.incorrectEvidenceGuidance,
        );
        expect(criterion.acceptableAlternatives).not.toHaveLength(0);
        expect(criterion.misconceptionIndicators[0].severity).toBe('MAJOR');
    });
});
