import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
    fireEvent,
    render as renderWithProviders,
    screen,
    waitFor,
    within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { QuestionBankPage } from './question-bank-page';

const mocks = vi.hoisted(() => ({
    useQuestions: vi.fn(),
    useQuestion: vi.fn(),
    useQuestionBankSummary: vi.fn(),
    useQuestionFilterOptions: vi.fn(),
    useRandomQuestion: vi.fn(),
    mutate: vi.fn(),
    randomMutate: vi.fn(),
    bookmarkResult: vi.fn(),
    successToast: vi.fn(),
    errorToast: vi.fn(),
    getQuestions: vi.fn(),
}));

vi.mock('@/hooks/question-bank', () => ({
    useQuestions: mocks.useQuestions,
    useQuestion: mocks.useQuestion,
    useQuestionBankSummary: mocks.useQuestionBankSummary,
    useQuestionFilterOptions: mocks.useQuestionFilterOptions,
    useRandomQuestion: mocks.useRandomQuestion,
    useQuestionBookmarkMutation: () => mocks.bookmarkResult(),
}));
vi.mock('sonner', () => ({
    toast: { success: mocks.successToast, error: mocks.errorToast },
}));
vi.mock('@/services/question-bank.service', () => ({
    getQuestions: mocks.getQuestions,
}));

function render(ui: React.ReactElement) {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    return renderWithProviders(ui, {
        wrapper: ({ children }) => (
            <QueryClientProvider client={client}>
                {children}
            </QueryClientProvider>
        ),
    });
}

const question = {
    id: 'q1',
    content: 'React render component như thế nào?',
    context: 'Ứng viên giải thích reconciliation.',
    category: 'TECHNICAL' as const,
    topic: 'React',
    difficulty: 'MEDIUM' as const,
    targetRole: 'Frontend Developer',
    experienceLevel: 'JUNIOR' as const,
    createdAt: '2026-11-14T00:00:00.000Z',
    updatedAt: '2026-11-14T00:00:00.000Z',
    isBookmarked: false,
};

function listResult(items = [question]) {
    return {
        data: {
            items,
            pagination: {
                page: 1,
                limit: 10,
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

function catalogPage(page: number) {
    const items = Array.from({ length: 10 }, (_, index) => {
        const position = (page - 1) * 10 + index + 1;
        return {
            ...question,
            id: `q${position}`,
            content: `Câu hỏi số ${position}`,
        };
    });
    return {
        ...listResult(items),
        data: {
            items,
            pagination: { page, limit: 10, total: 80, totalPages: 8 },
        },
    };
}

function mockPaginatedCatalog() {
    mocks.useQuestions.mockImplementation(({ page }) => catalogPage(page));
    mocks.useQuestion.mockImplementation((id: string) => ({
        data: { ...question, id, content: `Nội dung câu ${id.slice(1)}` },
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
    }));
}

describe('QuestionBankPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.useQuestions.mockReturnValue(listResult());
        mocks.useQuestion.mockReturnValue({
            data: question,
            isLoading: false,
            isError: false,
            refetch: vi.fn(),
        });
        mocks.useQuestionBankSummary.mockReturnValue({
            data: {
                totalQuestions: 80,
                bookmarkedQuestions: 12,
                featuredCategories: [],
            },
            isLoading: false,
        });
        mocks.useQuestionFilterOptions.mockReturnValue({
            data: {
                technologies: [{ value: 'react.core', label: 'React Core' }],
                topics: [{ value: 'React', label: 'React' }],
                targetRoles: [
                    {
                        value: 'Frontend Developer',
                        label: 'Frontend Developer',
                    },
                ],
            },
            isLoading: false,
            isError: false,
            refetch: vi.fn(),
        });
        mocks.useRandomQuestion.mockReturnValue({
            mutate: mocks.randomMutate,
            isPending: false,
        });
        mocks.bookmarkResult.mockReturnValue({
            mutate: mocks.mutate,
            isPending: false,
            variables: undefined,
            pendingQuestionIds: new Set<string>(),
        });
    });

    it('renders real summary data and requests a random question', async () => {
        const user = userEvent.setup();
        render(<QuestionBankPage />);

        expect(screen.getByText('Đã lưu')).toBeInTheDocument();
        expect(screen.getByText('12')).toBeInTheDocument();
        await user.click(
            screen.getByRole('button', { name: /Luyện tập ngẫu nhiên/ }),
        );
        expect(mocks.randomMutate).toHaveBeenCalledTimes(1);
    });

    it('keeps catalog results and random practice available when summary fails', async () => {
        const refetch = vi.fn();
        mocks.useQuestionBankSummary.mockReturnValue({
            isError: true,
            isLoading: false,
            refetch,
        });
        const user = userEvent.setup();
        render(<QuestionBankPage />);

        expect(screen.getByText(question.content)).toBeVisible();
        expect(
            screen.getByRole('button', { name: /Luyện tập ngẫu nhiên/ }),
        ).toBeEnabled();
        await user.click(
            screen.getByRole('button', { name: 'Tải lại thống kê' }),
        );
        expect(refetch).toHaveBeenCalledTimes(1);
    });

    it('browses questions inside a modal and restores focus to the latest row', async () => {
        const user = userEvent.setup();
        const second = { ...question, id: 'q2', content: 'Câu hỏi thứ hai' };
        mocks.useQuestions.mockReturnValue(listResult([question, second]));
        render(<QuestionBankPage />);

        await user.click(screen.getByText(question.content));
        const drawer = screen.getByRole('dialog', { name: 'Chi tiết câu hỏi' });
        expect(drawer).toHaveAttribute('aria-modal', 'true');
        await user.click(screen.getByRole('button', { name: 'Câu tiếp' }));
        await user.keyboard('{ArrowLeft}');
        expect(
            screen.getByRole('button', { name: 'Câu trước' }),
        ).toBeDisabled();
        await user.keyboard('{ArrowRight}');
        expect(screen.getByRole('button', { name: 'Câu tiếp' })).toBeDisabled();
        await user.click(
            screen.getByRole('button', { name: 'Danh sách câu hỏi' }),
        );
        const picker = screen.getByRole('region', { name: 'Chọn câu hỏi' });
        const active = picker.querySelector('button[aria-current="true"]');
        expect(active).toHaveTextContent(second.content);
        await user.click(screen.getByRole('button', { name: 'Về chi tiết' }));
        await user.click(
            screen.getByRole('button', { name: 'Đóng chi tiết câu hỏi' }),
        );
        expect(
            document.querySelector('[data-question-trigger="q2"]'),
        ).toHaveFocus();
    });

    it('paginates the drawer list without changing the main list page', async () => {
        const user = userEvent.setup();
        const distant = {
            ...question,
            id: 'q20',
            content: 'Câu hỏi ở trang tiếp theo',
        };
        mocks.useQuestions.mockImplementation(({ page }: { page: number }) => {
            const response = listResult(page === 1 ? [question] : [distant]);
            return {
                ...response,
                data: {
                    ...response.data,
                    pagination: {
                        ...response.data.pagination,
                        page,
                        total: 11,
                        totalPages: 2,
                    },
                },
            };
        });
        render(<QuestionBankPage />);
        await user.click(screen.getByText(question.content));
        await user.click(
            screen.getByRole('button', { name: 'Danh sách câu hỏi' }),
        );
        await user.click(
            screen.getByRole('button', { name: 'Trang danh sách tiếp' }),
        );
        await user.click(screen.getByRole('button', { name: 'Về chi tiết' }));
        expect(
            within(
                screen.getByRole('navigation', { name: 'Điều hướng câu hỏi' }),
            ).getByText('/ 11').parentElement,
        ).toHaveTextContent('1 / 11');
        await user.click(
            screen.getByRole('button', { name: 'Danh sách câu hỏi' }),
        );
        await user.click(
            screen.getByRole('button', { name: 'Trang danh sách tiếp' }),
        );
        await user.click(screen.getByText(distant.content));
        expect(mocks.useQuestion).toHaveBeenLastCalledWith(distant.id, true);
        await user.click(
            screen.getByRole('button', { name: 'Đóng chi tiết câu hỏi' }),
        );
        expect(screen.getByRole('button', { name: 'Bộ lọc' })).toHaveFocus();
        expect(screen.getByText(question.content)).toBeInTheDocument();
        expect(screen.queryByText(distant.content)).not.toBeInTheDocument();
    });

    it('steps from question 10 to 11 and back without moving the main list', async () => {
        const user = userEvent.setup();
        mockPaginatedCatalog();
        mocks.getQuestions.mockImplementation(
            async ({ page }) => catalogPage(page).data,
        );
        render(<QuestionBankPage />);
        await user.click(screen.getByText('Câu hỏi số 10', { exact: true }));
        const nav = within(
            screen.getByRole('navigation', { name: 'Điều hướng câu hỏi' }),
        );
        expect(nav.getByRole('button', { name: 'Câu tiếp' })).toBeEnabled();
        await user.click(nav.getByRole('button', { name: 'Câu tiếp' }));
        await waitFor(() =>
            expect(mocks.useQuestion).toHaveBeenLastCalledWith('q11', true),
        );
        expect(
            screen.getByRole('heading', { name: 'Nội dung câu 11' }),
        ).toBeVisible();
        expect(nav.getByText('/ 80').parentElement).toHaveTextContent(
            '11 / 80',
        );
        expect(mocks.getQuestions).toHaveBeenCalledWith(
            expect.objectContaining({ page: 2, limit: 10, sort: 'NEWEST' }),
        );
        expect(nav.getByRole('button', { name: 'Câu trước' })).toBeEnabled();
        await user.keyboard('{ArrowLeft}');
        await waitFor(() =>
            expect(mocks.useQuestion).toHaveBeenLastCalledWith('q10', true),
        );
        expect(nav.getByText('/ 80').parentElement).toHaveTextContent(
            '10 / 80',
        );
        await user.click(
            screen.getByRole('button', { name: 'Đóng chi tiết câu hỏi' }),
        );
        expect(
            screen.getByText('Câu hỏi số 1', { exact: true }),
        ).toBeInTheDocument();
        expect(
            document.querySelector('[data-question-trigger="q10"]'),
        ).toHaveFocus();
    });

    it('keeps the same question if the adjacent page fails and lets the user retry', async () => {
        const user = userEvent.setup();
        mockPaginatedCatalog();
        mocks.getQuestions
            .mockRejectedValueOnce(new Error('Offline'))
            .mockResolvedValueOnce(catalogPage(2).data);
        render(<QuestionBankPage />);
        await user.click(screen.getByText('Câu hỏi số 10', { exact: true }));
        await user.keyboard('{ArrowRight}');
        const nav = within(
            screen.getByRole('navigation', { name: 'Điều hướng câu hỏi' }),
        );
        expect(await nav.findByRole('alert')).toHaveTextContent(
            'Không tải được trang câu hỏi',
        );
        expect(mocks.useQuestion).toHaveBeenLastCalledWith('q10', true);
        await user.keyboard('{ArrowRight}');
        await waitFor(() =>
            expect(mocks.useQuestion).toHaveBeenLastCalledWith('q11', true),
        );
        expect(nav.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('uses relevant animated semantic icons for distinct question topics', () => {
        mocks.useQuestions.mockReturnValue(
            listResult([
                {
                    ...question,
                    id: 'q-index',
                    topic: 'Database indexes',
                    content: 'Khi nào nên dùng composite index?',
                },
                {
                    ...question,
                    id: 'q-collaboration',
                    topic: 'Technical collaboration',
                    content: 'Bạn giải quyết bất đồng kỹ thuật như thế nào?',
                },
            ]),
        );

        const { container } = render(<QuestionBankPage />);

        expect(
            container.querySelector('.pulsoicon-search-code'),
        ).toBeInTheDocument();
        expect(
            container.querySelector('.pulsoicon-handshake'),
        ).toBeInTheDocument();
    });

    it('debounces search and resets pagination when search changes', async () => {
        const user = userEvent.setup();
        render(<QuestionBankPage />);

        await user.type(screen.getByRole('searchbox'), 'React');

        await waitFor(() =>
            expect(mocks.useQuestions).toHaveBeenLastCalledWith(
                expect.objectContaining({ search: 'React', page: 1 }),
            ),
        );
    });

    it('renders accurate catalog empty and filtered no-result states', async () => {
        mocks.useQuestions.mockReturnValue(listResult([]));
        const { rerender } = render(<QuestionBankPage />);
        expect(
            screen.getByText('Chưa có câu hỏi được xuất bản'),
        ).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Bộ lọc' }));
        fireEvent.click(screen.getByRole('combobox', { name: /Chọn chủ đề/ }));
        fireEvent.click(screen.getByRole('option', { name: 'React' }));
        fireEvent.click(screen.getByRole('button', { name: /Áp dụng bộ lọc/ }));
        rerender(<QuestionBankPage />);
        expect(
            screen.getByText('Không tìm thấy câu hỏi phù hợp'),
        ).toBeInTheDocument();
    });

    it('shows loading and error states with retry', async () => {
        const user = userEvent.setup();
        const refetch = vi.fn();
        mocks.useQuestions.mockReturnValue({
            data: undefined,
            isLoading: true,
            isFetching: true,
            isError: false,
            refetch: vi.fn(),
        });
        const { rerender } = render(<QuestionBankPage />);
        expect(screen.getByLabelText('Đang tải câu hỏi')).toBeInTheDocument();

        mocks.useQuestions.mockReturnValue({
            data: undefined,
            isLoading: false,
            isFetching: false,
            isError: true,
            refetch,
        });
        rerender(<QuestionBankPage />);
        expect(
            screen.getByText('Không thể tải ngân hàng câu hỏi'),
        ).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Thử lại' }));
        expect(refetch).toHaveBeenCalledOnce();
    });

    it('shows non-blocking feedback while refreshing existing results', () => {
        mocks.useQuestions.mockReturnValue({
            ...listResult(),
            isFetching: true,
        });

        render(<QuestionBankPage />);

        expect(screen.getByText('Đang cập nhật')).toBeInTheDocument();
        expect(screen.getByText(question.content)).toBeInTheDocument();
        expect(
            screen.queryByLabelText('Đang tải câu hỏi'),
        ).not.toBeInTheDocument();
    });

    it('combines every supported filter and clears them without losing the page', async () => {
        const user = userEvent.setup();
        render(<QuestionBankPage />);

        await user.type(screen.getByRole('searchbox'), 'đồng bộ');
        await user.click(screen.getByRole('combobox', { name: 'Danh mục' }));
        await user.click(screen.getByRole('option', { name: 'Kỹ thuật' }));
        await user.click(screen.getByRole('combobox', { name: 'Độ khó' }));
        await user.click(screen.getByRole('option', { name: 'Khó' }));
        await user.click(screen.getByRole('combobox', { name: 'Sắp xếp' }));
        await user.click(screen.getByRole('option', { name: 'Chủ đề A–Z' }));

        await user.click(screen.getByRole('button', { name: 'Bộ lọc' }));
        await user.click(
            screen.getByRole('combobox', { name: /Chọn vai trò/ }),
        );
        await user.click(
            screen.getByRole('option', { name: 'Frontend Developer' }),
        );
        await user.keyboard('{Escape}');
        await user.click(screen.getByRole('combobox', { name: /Chọn chủ đề/ }));
        await user.click(screen.getByRole('option', { name: 'React' }));
        await user.click(screen.getByRole('checkbox', { name: 'Senior' }));
        await user.click(screen.getByRole('radio', { name: 'Đã lưu' }));
        await user.click(
            screen.getByRole('button', { name: /Áp dụng bộ lọc/ }),
        );

        expect(screen.getByRole('button', { name: '+2' })).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: '+2' }));
        expect(
            screen.getByRole('button', { name: 'Thu gọn' }),
        ).toBeInTheDocument();

        await waitFor(() =>
            expect(mocks.useQuestions).toHaveBeenLastCalledWith({
                page: 1,
                limit: 10,
                sort: 'TOPIC_ASC',
                search: 'đồng bộ',
                category: 'TECHNICAL',
                difficulty: 'HARD',
                experienceLevels: ['SENIOR'],
                technologies: undefined,
                topics: ['React'],
                targetRoles: ['Frontend Developer'],
                bookmarked: true,
            }),
        );

        await user.click(screen.getByRole('button', { name: 'Xóa tất cả' }));
        expect(screen.getByRole('searchbox')).toHaveValue('');
        await user.click(screen.getByRole('button', { name: 'Bộ lọc' }));
        expect(
            screen.getByRole('combobox', { name: /Chọn chủ đề/ }),
        ).toHaveTextContent('Chọn chủ đề');
        expect(
            screen.getByRole('combobox', { name: /Chọn vai trò/ }),
        ).toHaveTextContent('Tìm kiếm vai trò');
        await waitFor(() =>
            expect(mocks.useQuestions).toHaveBeenLastCalledWith({
                page: 1,
                limit: 10,
                sort: 'NEWEST',
                search: undefined,
                category: undefined,
                difficulty: undefined,
                experienceLevels: undefined,
                technologies: undefined,
                topics: undefined,
                targetRoles: undefined,
            }),
        );
    });

    it('keeps drawer edits as draft and discards them when closed', async () => {
        const user = userEvent.setup();
        render(<QuestionBankPage />);

        await user.click(screen.getByRole('button', { name: 'Bộ lọc' }));
        await user.click(screen.getByRole('combobox', { name: /Chọn chủ đề/ }));
        await user.click(screen.getByRole('option', { name: 'React' }));

        expect(mocks.useQuestions).toHaveBeenLastCalledWith(
            expect.not.objectContaining({ topics: ['React'] }),
        );

        await user.click(screen.getByRole('button', { name: 'Đóng' }));
        await user.click(screen.getByRole('button', { name: 'Bộ lọc' }));
        expect(
            screen.getByRole('combobox', { name: /Chọn chủ đề/ }),
        ).toHaveTextContent('Chọn chủ đề');
    });

    it('opens and closes the accessible detail drawer and toggles bookmark', async () => {
        const user = userEvent.setup();
        render(<QuestionBankPage />);

        await user.click(screen.getByRole('button', { name: 'Bộ lọc' }));
        await user.click(screen.getByRole('combobox', { name: /Chọn chủ đề/ }));
        await user.click(screen.getByRole('option', { name: 'React' }));
        await user.click(
            screen.getByRole('button', { name: /Áp dụng bộ lọc/ }),
        );

        await user.click(screen.getByText(question.content));
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(screen.getByText(question.context)).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Lưu câu hỏi' }));
        expect(mocks.mutate).toHaveBeenCalledWith(
            { questionId: 'q1', isBookmarked: false },
            expect.any(Object),
        );

        fireEvent.keyDown(document, { key: 'Escape' });
        await waitFor(() =>
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
        );
        await user.click(screen.getByRole('button', { name: 'Bộ lọc' }));
        expect(
            screen.getByRole('combobox', { name: /Chọn chủ đề/ }),
        ).toHaveTextContent('React');
        await user.click(screen.getByRole('button', { name: 'Đóng' }));

        await user.click(screen.getByText(question.content));
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: 'Bỏ bộ lọc React' }),
        ).toBeInTheDocument();
    });

    it('navigates pages and resets to page one when a filter changes', async () => {
        const user = userEvent.setup();
        mocks.useQuestions.mockImplementation((params: { page: number }) => ({
            ...listResult(),
            data: {
                items: [question],
                pagination: {
                    page: params.page,
                    limit: 10,
                    total: 24,
                    totalPages: 2,
                },
            },
        }));
        render(<QuestionBankPage />);

        await user.click(screen.getByRole('button', { name: 'Trang 2' }));
        expect(mocks.useQuestions).toHaveBeenLastCalledWith(
            expect.objectContaining({ page: 2 }),
        );

        await user.click(screen.getByRole('button', { name: 'Bộ lọc' }));
        await user.click(screen.getByRole('combobox', { name: /Chọn chủ đề/ }));
        await user.click(screen.getByRole('option', { name: 'React' }));
        await user.click(
            screen.getByRole('button', { name: /Áp dụng bộ lọc/ }),
        );
        expect(mocks.useQuestions).toHaveBeenLastCalledWith(
            expect.objectContaining({ page: 1, topics: ['React'] }),
        );
    });

    it('clamps long content and disables only the pending bookmark action', () => {
        const longQuestion = {
            ...question,
            content: 'Một câu hỏi kỹ thuật rất dài '.repeat(20),
        };
        mocks.useQuestions.mockReturnValue(listResult([longQuestion]));
        mocks.bookmarkResult.mockReturnValue({
            mutate: mocks.mutate,
            isPending: true,
            variables: { questionId: longQuestion.id },
            pendingQuestionIds: new Set([longQuestion.id]),
        });

        render(<QuestionBankPage />);

        expect(
            screen.getByRole('heading', {
                name: longQuestion.content.trim(),
            }),
        ).toHaveClass('line-clamp-2', 'break-words');
        expect(
            screen.getByRole('button', {
                name: `Lưu câu hỏi: ${longQuestion.content.trim()}`,
            }),
        ).toBeDisabled();
    });
});
