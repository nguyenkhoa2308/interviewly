import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { QuestionDetailPanel } from './question-detail-dialog';

const mocks = vi.hoisted(() => ({
    useQuestion: vi.fn(),
}));

vi.mock('@/hooks/question-bank', () => ({
    useQuestion: mocks.useQuestion,
}));

const question = {
    id: 'q1',
    content: 'React xử lý quá trình render và reconciliation như thế nào?',
    context:
        'Hãy phân tích trường hợp component cha cập nhật.\n\nNêu rõ giới hạn của memoization.',
    category: 'TECHNICAL' as const,
    topic: 'React',
    difficulty: 'MEDIUM' as const,
    targetRole: 'Frontend Developer',
    experienceLevel: 'JUNIOR' as const,
    createdAt: '2026-11-14T00:00:00.000Z',
    updatedAt: '2026-11-14T00:00:00.000Z',
    isBookmarked: false,
    referenceAnswer:
        'React so sánh cây phần tử mới với cây trước đó rồi cập nhật DOM tối thiểu.',
};

function renderDrawer(
    props: Partial<ComponentProps<typeof QuestionDetailPanel>> = {},
) {
    const onOpenChange = vi.fn();
    const onToggleBookmark = vi.fn();
    const baseProps: ComponentProps<typeof QuestionDetailPanel> = {
        questionId: 'q1',
        open: true,
        bookmarkPending: false,
        onOpenChange,
        onToggleBookmark,
        ...props,
    };
    const view = render(<QuestionDetailPanel {...baseProps} />);
    return {
        ...view,
        onOpenChange,
        onToggleBookmark,
        rerenderDrawer: (
            nextProps: Partial<ComponentProps<typeof QuestionDetailPanel>>,
        ) =>
            view.rerender(
                <QuestionDetailPanel {...baseProps} {...nextProps} />,
            ),
    };
}

describe('QuestionDetailDialog', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.useQuestion.mockReturnValue({
            data: question,
            isLoading: false,
            isError: false,
            refetch: vi.fn(),
        });
    });

    it('renders the question with non-duplicated metadata and preserved context', () => {
        renderDrawer();

        expect(
            screen.getByRole('heading', { name: question.content }),
        ).toHaveClass('break-words', '[overflow-wrap:anywhere]');
        expect(screen.getAllByText('React')).toHaveLength(1);
        expect(screen.getAllByText('Trung bình')).toHaveLength(1);
        const contextText = screen
            .getByRole('heading', { name: 'Bối cảnh' })
            .closest('section')
            ?.querySelector('p');
        expect(contextText?.textContent).toBe(question.context);
        expect(contextText).toHaveClass(
            'whitespace-pre-wrap',
            '[overflow-wrap:anywhere]',
        );
        expect(screen.getByText('Frontend Developer')).toBeInTheDocument();
        expect(screen.getByText('Junior')).toBeInTheDocument();
    });

    it('omits the context section when context is unavailable', () => {
        mocks.useQuestion.mockReturnValue({
            data: { ...question, context: null },
            isLoading: false,
            isError: false,
            refetch: vi.fn(),
        });

        renderDrawer();

        expect(
            screen.queryByRole('heading', { name: 'Bối cảnh' }),
        ).not.toBeInTheDocument();
    });

    it('shows mapped technology labels and preserves the direct practice link', async () => {
        mocks.useQuestion.mockReturnValue({
            data: { ...question, technologies: ['TypeScript'] },
            isLoading: false,
            isError: false,
        });
        renderDrawer();

        await waitFor(() =>
            expect(screen.getByText('Công nghệ')).toBeVisible(),
        );
        expect(screen.getByText('TypeScript')).toBeVisible();
        expect(screen.getByRole('link', { name: 'Luyện tập' })).toHaveAttribute(
            'href',
            '/practice?question=q1',
        );
    });

    it('keeps the reference answer collapsed by default and exposes an accessible disclosure', async () => {
        const user = userEvent.setup();
        renderDrawer();

        const trigger = screen.getByRole('button', {
            name: /Xem đáp án tham khảo/,
        });
        const panelId = trigger.getAttribute('aria-controls');
        expect(trigger).toHaveAttribute('aria-expanded', 'false');
        expect(panelId).toBeTruthy();
        expect(
            screen.queryByRole('region', { name: 'Đáp án tham khảo' }),
        ).not.toBeInTheDocument();

        await user.click(trigger);

        expect(trigger).toHaveAttribute('aria-expanded', 'true');
        expect(
            screen.getByRole('region', { name: 'Đáp án tham khảo' }),
        ).toHaveAttribute('id', panelId);
        expect(screen.getByText(question.referenceAnswer)).toBeInTheDocument();

        await user.click(
            screen.getByRole('button', { name: /Ẩn đáp án tham khảo/ }),
        );
        expect(trigger).toHaveAttribute('aria-expanded', 'false');
        expect(
            screen.queryByRole('region', { name: 'Đáp án tham khảo' }),
        ).not.toBeInTheDocument();
    });

    it('supports Enter and Space on the answer disclosure', async () => {
        const user = userEvent.setup();
        renderDrawer();
        const trigger = screen.getByRole('button', {
            name: /Xem đáp án tham khảo/,
        });

        await waitFor(() =>
            expect(
                screen.getByRole('button', {
                    name: 'Đóng chi tiết câu hỏi',
                }),
            ).toHaveFocus(),
        );
        trigger.focus();
        await user.keyboard('{Enter}');
        expect(trigger).toHaveAttribute('aria-expanded', 'true');

        trigger.focus();
        await user.keyboard('[Space]');
        expect(trigger).toHaveAttribute('aria-expanded', 'false');
    });

    it.each([null, '', '   '])(
        'omits the answer disclosure for unavailable content: %p',
        (referenceAnswer) => {
            mocks.useQuestion.mockReturnValue({
                data: { ...question, referenceAnswer },
                isLoading: false,
                isError: false,
                refetch: vi.fn(),
            });

            renderDrawer();

            expect(
                screen.queryByRole('button', {
                    name: /đáp án tham khảo/i,
                }),
            ).not.toBeInTheDocument();
        },
    );

    it('preserves newlines and safely wraps a long answer', async () => {
        const user = userEvent.setup();
        const referenceAnswer = `${'Một câu trả lời kỹ thuật dài. '.repeat(30)}\n\nDòng kết luận.`;
        mocks.useQuestion.mockReturnValue({
            data: { ...question, referenceAnswer },
            isLoading: false,
            isError: false,
            refetch: vi.fn(),
        });
        renderDrawer();

        await user.click(
            screen.getByRole('button', { name: /Xem đáp án tham khảo/ }),
        );
        const answer = screen
            .getByRole('region', { name: 'Đáp án tham khảo' })
            .querySelector('p');
        if (!answer) throw new Error('Expected the reference answer paragraph');
        expect(answer.textContent).toBe(referenceAnswer);
        expect(answer).toHaveClass(
            'whitespace-pre-wrap',
            '[overflow-wrap:anywhere]',
            'break-words',
        );
    });

    it('resets the answer when the question changes and when the drawer reopens', async () => {
        const user = userEvent.setup();
        const { rerenderDrawer } = renderDrawer();

        await user.click(
            screen.getByRole('button', { name: /Xem đáp án tham khảo/ }),
        );
        expect(screen.getByText(question.referenceAnswer)).toBeInTheDocument();

        const nextQuestion = {
            ...question,
            id: 'q2',
            content: 'Câu hỏi tiếp theo',
            referenceAnswer: 'Đáp án tiếp theo.',
        };
        mocks.useQuestion.mockReturnValue({
            data: nextQuestion,
            isLoading: false,
            isError: false,
            refetch: vi.fn(),
        });
        rerenderDrawer({ questionId: 'q2' });
        expect(
            screen.getByRole('button', { name: /Xem đáp án tham khảo/ }),
        ).toHaveAttribute('aria-expanded', 'false');
        expect(
            screen.queryByRole('region', { name: 'Đáp án tham khảo' }),
        ).not.toBeInTheDocument();

        await user.click(
            screen.getByRole('button', { name: /Xem đáp án tham khảo/ }),
        );
        rerenderDrawer({ questionId: 'q2', open: false });
        rerenderDrawer({ questionId: 'q2', open: true });
        expect(
            screen.getByRole('button', { name: /Xem đáp án tham khảo/ }),
        ).toHaveAttribute('aria-expanded', 'false');
    });

    it('does not render internal answer-adjacent metadata', () => {
        mocks.useQuestion.mockReturnValue({
            data: {
                ...question,
                explanation: 'Giải thích nội bộ không được hiển thị.',
                evaluationRubric: {
                    instructions: 'Rubric nội bộ không được hiển thị.',
                },
            },
            isLoading: false,
            isError: false,
            refetch: vi.fn(),
        });

        renderDrawer();

        expect(
            screen.queryByText('Giải thích nội bộ không được hiển thị.'),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByText('Rubric nội bộ không được hiển thị.'),
        ).not.toBeInTheDocument();
    });

    it('renders a stable loading skeleton', () => {
        mocks.useQuestion.mockReturnValue({
            data: undefined,
            isLoading: true,
            isError: false,
            refetch: vi.fn(),
        });

        renderDrawer();

        expect(
            screen.getByLabelText('Đang tải chi tiết câu hỏi'),
        ).toBeInTheDocument();
    });

    it('shows the detail error state and retries', async () => {
        const user = userEvent.setup();
        const refetch = vi.fn();
        mocks.useQuestion.mockReturnValue({
            data: undefined,
            isLoading: false,
            isError: true,
            refetch,
        });
        renderDrawer();

        await user.click(screen.getByRole('button', { name: 'Thử lại' }));

        expect(refetch).toHaveBeenCalledOnce();
    });

    it('supports close and bookmark actions with a guarded pending state', async () => {
        const user = userEvent.setup();
        const { onOpenChange, onToggleBookmark } = renderDrawer({
            bookmarkPending: true,
        });

        expect(
            screen.getByRole('button', { name: 'Lưu câu hỏi' }),
        ).toBeDisabled();
        await user.click(
            screen.getByRole('button', { name: 'Đóng chi tiết câu hỏi' }),
        );
        expect(onOpenChange).toHaveBeenCalledWith(false);
        expect(onToggleBookmark).not.toHaveBeenCalled();
    });

    it('uses the current bookmark state for the footer action', async () => {
        const user = userEvent.setup();
        const bookmarkedQuestion = { ...question, isBookmarked: true };
        mocks.useQuestion.mockReturnValue({
            data: bookmarkedQuestion,
            isLoading: false,
            isError: false,
            refetch: vi.fn(),
        });
        const { onToggleBookmark } = renderDrawer();

        await user.click(
            screen.getByRole('button', { name: 'Bỏ lưu câu hỏi' }),
        );

        expect(onToggleBookmark).toHaveBeenCalledWith(bookmarkedQuestion);
    });
});
