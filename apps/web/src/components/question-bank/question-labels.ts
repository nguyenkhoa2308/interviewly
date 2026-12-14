import type {
    QuestionCategory,
    QuestionDifficulty,
    QuestionExperienceLevel,
} from '@/types/question-bank';

export const CATEGORY_LABELS: Record<QuestionCategory, string> = {
    GENERAL: 'Tổng quát',
    TECHNICAL: 'Kỹ thuật',
    BEHAVIORAL: 'Hành vi',
    CODING: 'Lập trình',
    SYSTEM_DESIGN: 'Thiết kế hệ thống',
    PROJECT_EXPERIENCE: 'Kinh nghiệm dự án',
};

export const DIFFICULTY_LABELS: Record<QuestionDifficulty, string> = {
    EASY: 'Dễ',
    MEDIUM: 'Trung bình',
    HARD: 'Khó',
};

export const EXPERIENCE_LABELS: Record<QuestionExperienceLevel, string> = {
    INTERN: 'Thực tập',
    FRESHER: 'Fresher',
    JUNIOR: 'Junior',
    MIDDLE: 'Middle',
    SENIOR: 'Senior',
    LEAD: 'Lead',
};
