import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api-error';
import { AdminQuestionReviewDrawer } from './admin-question-review-drawer';

const mocks = vi.hoisted(() => ({
    useAdminQuestion: vi.fn(),
    reviewMutate: vi.fn(),
    publishMutate: vi.fn(),
    refetch: vi.fn(),
    errorToast: vi.fn(),
    successToast: vi.fn(),
}));

vi.mock('@/hooks/admin-question-review', () => ({
    useAdminQuestion: mocks.useAdminQuestion,
    useReviewAdminQuestion: () => ({
        mutate: mocks.reviewMutate,
        isPending: false,
    }),
    usePublishAdminQuestion: () => ({
        mutate: mocks.publishMutate,
        isPending: false,
    }),
}));
vi.mock('sonner', () => ({
    toast: { error: mocks.errorToast, success: mocks.successToast },
}));

const question = {
    id: '00000000-0000-4000-8000-000000000001',
    externalKey: 'frontend.react.rendering.001',
    content: 'Giải thích cơ chế reconciliation trong React.',
    context: 'Một component render lại nhiều lần.',
    topic: 'React',
    primaryTopic: { key: 'frontend.react', name: 'React' },
    category: 'TECHNICAL' as const,
    difficulty: 'MEDIUM' as const,
    targetRole: 'Frontend Developer',
    experienceLevel: 'MIDDLE' as const,
    reviewStatus: 'IN_REVIEW' as const,
    publicationStatus: 'DRAFT' as const,
    contentVersion: 3,
    rubricVersion: 2,
    updatedAt: '2026-11-19T08:00:00.000Z',
    createdAt: '2026-11-18T08:00:00.000Z',
    referenceAnswer: 'React so sánh cây phần tử và cập nhật tối thiểu DOM.',
    explanation: 'Identity, type và key ảnh hưởng việc tái sử dụng component.',
    evaluationRubric: {
        schemaVersion: 1 as const,
        rubricVersion: 2,
        evaluationMode: 'SEMANTIC_EVIDENCE' as const,
        instructions: 'Đánh giá theo lập luận, không exact matching.',
        criteria: [
            {
                key: 'mechanism',
                description: 'Giải thích đúng cơ chế so sánh',
                weight: 100,
                expectedEvidence: ['Nêu được vai trò type và key'],
                missingEvidenceGuidance: 'Thiếu vai trò key.',
                incorrectEvidenceGuidance:
                    'Cho rằng React so sánh HTML string.',
                misconceptionIndicators: [],
                acceptableAlternatives: ['Mô tả bằng ví dụ component tree'],
            },
        ],
    },
    approvedContentVersion: null,
    approvedRubricVersion: null,
    reviewedAt: null,
    verifiedAt: null,
    keyPoints: [
        {
            key: 'identity',
            description: 'Type và key xác định identity.',
            sortOrder: 0,
            isRequired: true,
        },
    ],
    sources: [
        {
            url: 'https://react.dev/learn/preserving-and-resetting-state',
            title: 'Preserving and Resetting State',
            publisher: 'React',
            sourceType: 'OFFICIAL_DOCS',
            license: null,
            accessedAt: '2026-11-19T08:00:00.000Z',
        },
    ],
    reviewEvents: [
        {
            id: '00000000-0000-4000-8000-000000000002',
            questionId: '00000000-0000-4000-8000-000000000001',
            actorUserId: '00000000-0000-4000-8000-000000000003',
            action: 'START_REVIEW' as const,
            previousStatus: 'DRAFT' as const,
            newStatus: 'IN_REVIEW' as const,
            contentVersion: 3,
            rubricVersion: 2,
            reason: null,
            createdAt: '2026-11-19T08:00:00.000Z',
            actor: {
                id: '00000000-0000-4000-8000-000000000003',
                fullName: 'Admin Reviewer',
            },
        },
    ],
    revisions: [],
};

describe('AdminQuestionReviewDrawer', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.useAdminQuestion.mockReturnValue({
            data: question,
            isLoading: false,
            isError: false,
            error: null,
            refetch: mocks.refetch,
        });
    });

    it('renders confidential detail sections and legal actions', () => {
        renderDrawer();
        expect(screen.getByText(question.referenceAnswer)).toBeInTheDocument();
        expect(
            screen.getByText('Rubric đánh giá ngữ nghĩa'),
        ).toBeInTheDocument();
        expect(
            screen.getByText('Preserving and Resetting State'),
        ).toBeInTheDocument();
        expect(screen.getByText(/Admin Reviewer · C3\/R2/)).toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: 'Phê duyệt' }),
        ).toBeInTheDocument();
        expect(
            screen.queryByRole('button', { name: 'Xuất bản' }),
        ).not.toBeInTheDocument();
    });

    it('requires a reason and sends current versions for request changes', async () => {
        const user = userEvent.setup();
        renderDrawer();
        await user.click(
            screen.getByRole('button', { name: 'Yêu cầu chỉnh sửa' }),
        );
        await user.click(screen.getByRole('button', { name: 'Xác nhận' }));
        expect(
            screen.getByText('Vui lòng nhập lý do có ý nghĩa.'),
        ).toBeInTheDocument();

        await user.type(
            screen.getByRole('textbox', { name: /Lý do/ }),
            'Cần làm rõ vai trò của key.',
        );
        await user.click(screen.getByRole('button', { name: 'Xác nhận' }));
        expect(mocks.reviewMutate).toHaveBeenCalledWith(
            {
                questionId: question.id,
                command: {
                    action: 'REQUEST_CHANGES',
                    expectedContentVersion: 3,
                    expectedRubricVersion: 2,
                    reason: 'Cần làm rõ vai trò của key.',
                },
            },
            expect.any(Object),
        );
    });

    it('refetches and closes stale confirmation after a 409', async () => {
        mocks.reviewMutate.mockImplementation((_variables, handlers) => {
            handlers.onError(new ApiError('conflict', 'STALE_VERSION', 409));
        });
        const user = userEvent.setup();
        renderDrawer();
        await user.click(screen.getByRole('button', { name: 'Phê duyệt' }));
        await user.click(screen.getByRole('button', { name: 'Xác nhận' }));
        expect(mocks.errorToast).toHaveBeenCalledWith(
            'Nội dung câu hỏi đã thay đổi',
            expect.any(Object),
        );
        expect(mocks.refetch).toHaveBeenCalled();
        await waitFor(() =>
            expect(
                screen.queryByText('Xác nhận phê duyệt'),
            ).not.toBeInTheDocument(),
        );
    });

    it('keeps read-only detail visible when reviewer connection returns 503', async () => {
        mocks.reviewMutate.mockImplementation((_variables, handlers) => {
            handlers.onError(
                new ApiError('unavailable', 'REVIEW_DATABASE_UNAVAILABLE', 503),
            );
        });
        const user = userEvent.setup();
        renderDrawer();
        await user.click(screen.getByRole('button', { name: 'Phê duyệt' }));
        await user.click(screen.getByRole('button', { name: 'Xác nhận' }));
        expect(mocks.errorToast).toHaveBeenCalledWith(
            'Tạm thời không thể kiểm duyệt',
            expect.any(Object),
        );
        expect(screen.getByText(question.referenceAnswer)).toBeInTheDocument();
    });

    it('closes with Escape', async () => {
        const onOpenChange = vi.fn();
        renderDrawer(onOpenChange);
        fireEvent.keyDown(document, { key: 'Escape' });
        await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    });
});

function renderDrawer(onOpenChange = vi.fn()) {
    return render(
        <AdminQuestionReviewDrawer
            questionId={question.id}
            open
            authorized
            onOpenChange={onOpenChange}
        />,
    );
}
