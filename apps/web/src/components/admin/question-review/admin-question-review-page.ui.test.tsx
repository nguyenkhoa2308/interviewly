import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminQuestionReviewPage } from './admin-question-review-page';

const mocks = vi.hoisted(() => ({
    useAdminQuestions: vi.fn(),
    useMe: vi.fn(),
}));

vi.mock('@/hooks/admin-question-review', () => ({
    useAdminQuestions: mocks.useAdminQuestions,
}));
vi.mock('@/hooks/auth/use-me', () => ({ useMe: mocks.useMe }));
vi.mock('./admin-question-review-drawer', () => ({
    AdminQuestionReviewDrawer: ({ open }: { open: boolean }) =>
        open ? <div data-testid="review-drawer" /> : null,
}));

const item = {
    id: 'q1',
    externalKey: 'frontend.react.001',
    content: 'Giải thích reconciliation trong React.',
    topic: 'React',
    primaryTopic: { key: 'frontend.react', name: 'React' },
    category: 'TECHNICAL' as const,
    difficulty: 'MEDIUM' as const,
    targetRole: 'Frontend Developer',
    experienceLevel: 'MIDDLE' as const,
    reviewStatus: 'DRAFT' as const,
    publicationStatus: 'DRAFT' as const,
    contentVersion: 1,
    rubricVersion: 1,
    updatedAt: '2026-11-19T08:00:00.000Z',
};

function queryResult(items = [item]) {
    return {
        data: {
            items,
            pagination: {
                page: 1,
                limit: 20,
                total: items.length,
                totalPages: items.length ? 1 : 0,
            },
        },
        isLoading: false,
        isFetching: false,
        isError: false,
        refetch: vi.fn(),
    };
}

describe('AdminQuestionReviewPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.useMe.mockReturnValue({
            data: { role: 'ADMIN', status: 'ACTIVE' },
        });
        mocks.useAdminQuestions.mockReturnValue(queryResult());
    });

    it('enables admin query only for an active administrator', () => {
        const { rerender } = render(<AdminQuestionReviewPage />);
        expect(mocks.useAdminQuestions).toHaveBeenLastCalledWith(
            expect.objectContaining({ page: 1, limit: 20 }),
            true,
        );

        mocks.useMe.mockReturnValue({
            data: { role: 'USER', status: 'ACTIVE' },
        });
        rerender(<AdminQuestionReviewPage />);
        expect(mocks.useAdminQuestions).toHaveBeenLastCalledWith(
            expect.any(Object),
            false,
        );
    });

    it('debounces search and resets the page contract to one', async () => {
        const user = userEvent.setup();
        render(<AdminQuestionReviewPage />);
        await user.type(screen.getByRole('searchbox'), 'event loop');
        await waitFor(() =>
            expect(mocks.useAdminQuestions).toHaveBeenLastCalledWith(
                expect.objectContaining({ search: 'event loop', page: 1 }),
                true,
            ),
        );
    });

    it('opens the review drawer from a table row', async () => {
        const user = userEvent.setup();
        render(<AdminQuestionReviewPage />);
        await user.click(screen.getAllByText(item.content)[0]);
        expect(screen.getByTestId('review-drawer')).toBeInTheDocument();
    });

    it('distinguishes empty catalog from filtered no-results', () => {
        mocks.useAdminQuestions.mockReturnValue(queryResult([]));
        const { rerender } = render(<AdminQuestionReviewPage />);
        expect(
            screen.getByText('Hàng đợi kiểm duyệt đang trống'),
        ).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText('Lọc theo chủ đề'), {
            target: { value: 'React' },
        });
        rerender(<AdminQuestionReviewPage />);
        expect(
            screen.getByText('Không có kết quả phù hợp'),
        ).toBeInTheDocument();
    });

    it('renders loading and request error states', () => {
        mocks.useAdminQuestions.mockReturnValue({
            data: undefined,
            isLoading: true,
            isFetching: true,
            isError: false,
            refetch: vi.fn(),
        });
        const { rerender } = render(<AdminQuestionReviewPage />);
        expect(
            screen.getByLabelText('Đang tải hàng đợi kiểm duyệt'),
        ).toBeInTheDocument();

        mocks.useAdminQuestions.mockReturnValue({
            data: undefined,
            isLoading: false,
            isFetching: false,
            isError: true,
            refetch: vi.fn(),
        });
        rerender(<AdminQuestionReviewPage />);
        expect(
            screen.getByText('Không thể tải hàng đợi kiểm duyệt'),
        ).toBeInTheDocument();
    });
});
