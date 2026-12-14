import type {
    QuestionCategory,
    QuestionDifficulty,
    QuestionExperienceLevel,
} from './question-bank';

export type QuestionReviewStatus =
    'DRAFT' | 'IN_REVIEW' | 'APPROVED' | 'CHANGES_REQUESTED' | 'REJECTED';

export type QuestionPublicationStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type QuestionReviewAction =
    'START_REVIEW' | 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT' | 'REOPEN';

export type AdminQuestionSort =
    'UPDATED_DESC' | 'UPDATED_ASC' | 'CREATED_DESC' | 'EXTERNAL_KEY_ASC';

export interface AdminQuestionListParams {
    search?: string;
    topic?: string;
    category?: QuestionCategory;
    difficulty?: QuestionDifficulty;
    reviewStatus?: QuestionReviewStatus;
    publicationStatus?: QuestionPublicationStatus;
    sort?: AdminQuestionSort;
    page: number;
    limit: number;
}

export interface AdminQuestionListItem {
    id: string;
    externalKey: string | null;
    content: string;
    topic: string;
    primaryTopic: { key: string; name: string } | null;
    category: QuestionCategory;
    difficulty: QuestionDifficulty;
    targetRole: string;
    experienceLevel: QuestionExperienceLevel | null;
    reviewStatus: QuestionReviewStatus;
    publicationStatus: QuestionPublicationStatus;
    contentVersion: number;
    rubricVersion: number;
    updatedAt: string;
}

export interface AdminQuestionPage {
    items: AdminQuestionListItem[];
    pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
    };
}

export interface RubricMisconception {
    key: string;
    description: string;
    severity: 'MINOR' | 'MAJOR';
}

export interface SemanticRubricCriterion {
    key: string;
    description: string;
    weight: number;
    expectedEvidence: string[];
    missingEvidenceGuidance: string;
    incorrectEvidenceGuidance: string;
    misconceptionIndicators: RubricMisconception[];
    acceptableAlternatives: string[];
}

export interface SemanticEvaluationRubric {
    schemaVersion: 1;
    rubricVersion: number;
    evaluationMode: 'SEMANTIC_EVIDENCE';
    instructions: string;
    criteria: SemanticRubricCriterion[];
}

export interface AdminQuestionDetail extends AdminQuestionListItem {
    context: string | null;
    referenceAnswer: string | null;
    explanation: string | null;
    evaluationRubric: SemanticEvaluationRubric | null;
    approvedContentVersion: number | null;
    approvedRubricVersion: number | null;
    reviewedAt: string | null;
    verifiedAt: string | null;
    createdAt: string;
    keyPoints: Array<{
        key: string;
        description: string;
        sortOrder: number;
        isRequired: boolean;
    }>;
    sources: Array<{
        url: string;
        title: string;
        publisher: string | null;
        sourceType: string;
        license: string | null;
        accessedAt: string;
    }>;
    reviewEvents: Array<{
        id: string;
        questionId: string;
        actorUserId: string;
        action: QuestionReviewAction;
        previousStatus: QuestionReviewStatus;
        newStatus: QuestionReviewStatus;
        contentVersion: number;
        rubricVersion: number;
        reason: string | null;
        createdAt: string;
        actor: { id: string; fullName: string };
    }>;
    revisions: Array<{
        id: string;
        contentVersion: number;
        rubricVersion: number;
        reviewStatus: QuestionReviewStatus;
        reviewedAt: string | null;
        verifiedAt: string | null;
        createdAt: string;
    }>;
}

export interface ReviewQuestionCommand {
    action: QuestionReviewAction;
    expectedContentVersion: number;
    expectedRubricVersion: number;
    reason?: string;
}

export interface PublishQuestionCommand {
    expectedContentVersion: number;
    expectedRubricVersion: number;
}

export interface AdminQuestionMutationResult {
    id: string;
    reviewStatus: QuestionReviewStatus;
    publicationStatus: QuestionPublicationStatus;
    contentVersion: number;
    rubricVersion: number;
    approvedContentVersion: number | null;
    approvedRubricVersion: number | null;
    reviewedAt: string | null;
    verifiedAt: string | null;
}
