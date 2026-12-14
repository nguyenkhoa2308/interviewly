export type QuestionCategory =
    | 'GENERAL'
    | 'TECHNICAL'
    | 'BEHAVIORAL'
    | 'CODING'
    | 'SYSTEM_DESIGN'
    | 'PROJECT_EXPERIENCE';

export type QuestionDifficulty = 'EASY' | 'MEDIUM' | 'HARD';

export type QuestionExperienceLevel =
    'INTERN' | 'FRESHER' | 'JUNIOR' | 'MIDDLE' | 'SENIOR' | 'LEAD';

export type QuestionListSort = 'NEWEST' | 'OLDEST' | 'TOPIC_ASC';

export interface PublicQuestion {
    id: string;
    content: string;
    context: string | null;
    category: QuestionCategory;
    topic: string;
    difficulty: QuestionDifficulty;
    targetRole: string;
    experienceLevel: QuestionExperienceLevel | null;
    createdAt: string;
    updatedAt: string;
    isBookmarked: boolean;
    practice?: { practiced: boolean; latestScore: number | null };
}

export interface PublicQuestionDetail extends PublicQuestion {
    referenceAnswer: string | null;
    technologies?: string[];
}

export interface QuestionListParams {
    search?: string;
    category?: QuestionCategory;
    topic?: string;
    difficulty?: QuestionDifficulty;
    targetRole?: string;
    experienceLevel?: QuestionExperienceLevel;
    technologies?: string[];
    topics?: string[];
    topicGroup?: string;
    targetRoles?: string[];
    experienceLevels?: QuestionExperienceLevel[];
    bookmarked?: boolean;
    practiced?: boolean;
    sort?: QuestionListSort;
    page: number;
    limit: number;
}

export interface QuestionFilterOption {
    value: string;
    label: string;
}

export interface QuestionFilterOptions {
    technologies: QuestionFilterOption[];
    topics: QuestionFilterOption[];
    targetRoles: QuestionFilterOption[];
}

export interface QuestionPage {
    items: PublicQuestion[];
    pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
    };
}

export interface QuestionBankSummary {
    totalQuestions: number;
    bookmarkedQuestions: number;
    featuredCategories: Array<{
        key: string;
        label: string;
        count: number;
    }>;
}

export interface QuestionBookmark {
    id: string;
    questionId: string;
    createdAt: string;
}

export interface RemovedQuestionBookmark {
    questionId: string;
    bookmarked: false;
}
