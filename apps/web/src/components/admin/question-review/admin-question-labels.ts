import type {
    QuestionPublicationStatus,
    QuestionReviewAction,
    QuestionReviewStatus,
} from '@/types/admin-question-review';
import type {
    QuestionCategory,
    QuestionDifficulty,
} from '@/types/question-bank';

export const ADMIN_CATEGORY_LABELS: Record<QuestionCategory, string> = {
    GENERAL: 'Tổng quát',
    TECHNICAL: 'Kỹ thuật',
    BEHAVIORAL: 'Hành vi',
    CODING: 'Lập trình',
    SYSTEM_DESIGN: 'Thiết kế hệ thống',
    PROJECT_EXPERIENCE: 'Kinh nghiệm dự án',
};

export const ADMIN_DIFFICULTY_LABELS: Record<QuestionDifficulty, string> = {
    EASY: 'Dễ',
    MEDIUM: 'Trung bình',
    HARD: 'Khó',
};

export const REVIEW_STATUS_LABELS: Record<QuestionReviewStatus, string> = {
    DRAFT: 'Bản nháp',
    IN_REVIEW: 'Đang duyệt',
    APPROVED: 'Đã duyệt',
    CHANGES_REQUESTED: 'Cần chỉnh sửa',
    REJECTED: 'Đã từ chối',
};

export const PUBLICATION_STATUS_LABELS: Record<
    QuestionPublicationStatus,
    string
> = {
    DRAFT: 'Chưa xuất bản',
    PUBLISHED: 'Đã xuất bản',
    ARCHIVED: 'Đã lưu trữ',
};

export const REVIEW_ACTION_LABELS: Record<QuestionReviewAction, string> = {
    START_REVIEW: 'Bắt đầu duyệt',
    APPROVE: 'Phê duyệt',
    REQUEST_CHANGES: 'Yêu cầu chỉnh sửa',
    REJECT: 'Từ chối',
    REOPEN: 'Mở lại đánh giá',
};

export function availableReviewActions(
    status: QuestionReviewStatus,
): QuestionReviewAction[] {
    if (status === 'DRAFT') return ['START_REVIEW'];
    if (status === 'IN_REVIEW') return ['APPROVE', 'REQUEST_CHANGES', 'REJECT'];
    if (status === 'CHANGES_REQUESTED' || status === 'REJECTED')
        return ['REOPEN'];
    return [];
}
