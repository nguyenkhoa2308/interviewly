import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PracticeOverview } from './practice-overview';

const mocks = vi.hoisted(() => ({
    history: vi.fn(),
    stats: vi.fn(),
}));
vi.mock('@/services/practice.service', () => ({
    listPracticeAttempts: mocks.history,
    getPracticeStats: mocks.stats,
    practiceStatsDays: [7, 30, 90],
}));

function renderOverview() {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    render(
        <QueryClientProvider client={client}>
            <PracticeOverview />
        </QueryClientProvider>,
    );
    return client;
}

describe('Practice overview', () => {
    beforeEach(() => {
        vi.resetAllMocks();
        const empty = { attempts: 0, questions: 0, averageScore: null };
        mocks.stats.mockResolvedValue({
            current: empty,
            previous: empty,
            daily: [{ date: '2026-11-30', averageScore: null }],
        });
    });

    it('keeps navigation usable when history is empty', async () => {
        mocks.history.mockResolvedValue({
            items: [],
            pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
        });
        renderOverview();
        expect(
            screen.getByRole('heading', { name: 'Luyện tập của bạn' }),
        ).toBeVisible();
        expect(
            await screen.findByText('Chưa có lượt luyện tập nào'),
        ).toBeVisible();
        expect(
            await screen.findByText('Chưa có hoạt động trong kỳ này'),
        ).toBeVisible();
        expect(
            screen.queryByRole('img', { name: /trên 10/ }),
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole('link', { name: /Theo chủ đề/ }),
        ).toHaveAttribute('href', '/practice?view=topics');
        expect(
            screen.getByRole('link', { name: /Câu hỏi đã lưu/ }),
        ).toHaveAttribute('href', '/saved');
        expect(
            screen.getByRole('link', { name: 'Chọn câu hỏi khác' }),
        ).toHaveAttribute('href', '/practice?view=topics');
        expect(
            screen.getByRole('link', { name: /Lịch sử luyện tập/ }),
        ).toHaveAttribute('href', '/practice?view=history');
        expect(
            screen.getByRole('link', { name: 'Xem tất cả' }),
        ).toHaveAttribute('href', '/practice?view=history');
        expect(mocks.history).toHaveBeenCalledWith(1);
        const startLinks = screen.getAllByRole('link', {
            name: 'Bắt đầu luyện tập',
        });
        expect(startLinks).toHaveLength(2);
        for (const link of startLinks) {
            expect(link).toHaveAttribute('href', '/practice?view=round');
        }
    });

    it('expands and paginates history inside the card, then returns to the latest three', async () => {
        const user = userEvent.setup();
        const items = Array.from({ length: 11 }, (_, index) => ({
            id: `attempt-${index + 1}`,
            status: 'COMPLETED',
            score: 8,
            createdAt: '2026-11-29T17:01:00.000Z',
            question: {
                content: `Câu luyện tập ${index + 1}`,
                category: 'CODING',
                topic: 'TypeScript',
                difficulty: 'MEDIUM',
            },
        }));
        mocks.history.mockImplementation(async (page: number) => ({
            items: items.slice((page - 1) * 10, page * 10),
            pagination: { page, limit: 10, total: 11, totalPages: 2 },
        }));
        renderOverview();

        const toggle = await screen.findByRole('button', {
            name: 'Xem tất cả',
        });
        expect(toggle).toHaveAttribute('aria-expanded', 'false');
        expect(screen.queryByText('Câu luyện tập 4')).not.toBeInTheDocument();
        toggle.focus();
        await user.keyboard('{Enter}');
        expect(toggle).toHaveAttribute('aria-expanded', 'true');
        expect(toggle).toHaveFocus();
        expect(screen.getByText('Câu luyện tập 4')).toBeVisible();
        expect(screen.getByText('Trang 1 / 2')).toBeVisible();
        expect(mocks.history).toHaveBeenCalledTimes(1);

        await user.click(screen.getByRole('button', { name: 'Trang sau' }));
        expect(await screen.findByText('Câu luyện tập 11')).toBeVisible();
        expect(screen.getByText('Trang 2 / 2')).toBeVisible();
        expect(mocks.history).toHaveBeenLastCalledWith(2);
        expect(
            screen.getByRole('button', { name: 'Trang sau' }),
        ).toBeDisabled();

        await user.click(screen.getByRole('button', { name: 'Thu gọn' }));
        expect(await screen.findByText('Câu luyện tập 1')).toBeVisible();
        expect(screen.queryByText('Câu luyện tập 4')).not.toBeInTheDocument();
        expect(toggle).toHaveAttribute('aria-expanded', 'false');
    });

    it('shows server-calculated KPIs and only three recent attempts', async () => {
        mocks.stats.mockResolvedValue({
            current: { attempts: 12, questions: 6, averageScore: 7.8 },
            previous: { attempts: 8, questions: 5, averageScore: 7.2 },
            daily: [{ date: '2026-11-30', averageScore: 7.8 }],
        });
        const items = [
            { id: 'one', status: 'COMPLETED', score: 8.5 },
            { id: 'two', status: 'FAILED', score: null },
            { id: 'three', status: 'EVALUATING', score: null },
            { id: 'four', status: 'COMPLETED', score: 7 },
        ].map((attempt) => ({
            ...attempt,
            createdAt: '2026-11-29T17:01:00.000Z',
            question: {
                content: `Question ${attempt.id}`,
                topic: 'Backend',
                difficulty: 'MEDIUM',
            },
        }));
        mocks.history.mockResolvedValue({
            items,
            pagination: { page: 1, limit: 10, total: 52, totalPages: 6 },
        });
        renderOverview();
        expect(await screen.findByText('12')).toBeVisible();
        expect(screen.queryByText('52')).not.toBeInTheDocument();
        expect(screen.getByText('+50%')).toBeVisible();
        expect(screen.getByText('+0,6')).toBeVisible();
        expect(screen.getByText('+20%')).toBeVisible();
        expect(
            screen.getByRole('img', { name: '30/11: 7,8 trên 10' }),
        ).toBeVisible();
        expect(screen.getByText('8,5/10')).toBeVisible();
        const recentRow = screen.getByRole('link', { name: /Question one/ });
        expect(recentRow).toHaveAttribute('href', '/practice?attempt=one');
        expect(within(recentRow).getByText('Backend')).toBeVisible();
        expect(within(recentRow).getByText('Trung bình')).toBeVisible();
        expect(within(recentRow).getByText('30/11/2026')).toBeVisible();
        expect(screen.getByText('Đánh giá thất bại')).toBeVisible();
        expect(screen.getByText('Đang đánh giá')).toBeVisible();
        expect(screen.queryByText('Question four')).not.toBeInTheDocument();
        expect(
            within(
                screen.getByText('Điểm trung bình').parentElement!,
            ).getByText('/ 10'),
        ).toBeVisible();
    });

    it('requests a new period independently of recent history', async () => {
        const user = userEvent.setup();
        mocks.history.mockResolvedValue({
            items: [],
            pagination: { total: 0 },
        });
        renderOverview();
        expect(mocks.stats).toHaveBeenCalledWith(7);
        const periodSelect = screen.getByRole('combobox', {
            name: 'Khoảng thời gian thống kê',
        });
        expect(periodSelect).toHaveTextContent('7 ngày gần nhất');
        await user.click(periodSelect);
        await user.click(
            screen.getByRole('option', { name: '30 ngày gần nhất' }),
        );
        expect(periodSelect).toHaveTextContent('30 ngày gần nhất');
        expect(mocks.stats).toHaveBeenLastCalledWith(30);
        expect(mocks.history).toHaveBeenCalledTimes(1);
    });

    it('offers retry when history fails and keeps the random round available', async () => {
        const user = userEvent.setup();
        mocks.history.mockRejectedValue(new Error('Network failure'));
        renderOverview();
        expect(
            await screen.findByText('Không thể tải lịch sử luyện tập'),
        ).toBeVisible();
        await user.click(screen.getByRole('button', { name: 'Thử lại' }));
        expect(mocks.history).toHaveBeenCalledTimes(2);
        expect(
            screen.getByRole('link', { name: /Luyện tập ngẫu nhiên/ }),
        ).toHaveAttribute('href', '/practice?view=random');
    });

    it('distinguishes unscored attempts from empty periods and unavailable stats', async () => {
        const user = userEvent.setup();
        mocks.history.mockResolvedValue({
            items: [],
            pagination: { total: 0 },
        });
        mocks.stats.mockRejectedValueOnce(new Error('Unavailable'));
        mocks.stats.mockResolvedValueOnce({
            current: { attempts: 2, questions: 1, averageScore: null },
            previous: { attempts: 0, questions: 0, averageScore: null },
            daily: [{ date: '2026-11-30', averageScore: null }],
        });
        renderOverview();
        expect(
            await screen.findByText('Không thể tải thống kê luyện tập'),
        ).toBeVisible();
        expect(screen.getByRole('link', { name: /Theo chủ đề/ })).toBeVisible();
        await user.click(screen.getByRole('button', { name: 'Thử lại' }));
        expect(
            await screen.findByText('Chưa có điểm luyện tập trong kỳ này'),
        ).toBeVisible();
    });

    it('refreshes the selected period when an evaluating attempt receives a zero score', async () => {
        const pending = {
            id: 'pending',
            status: 'EVALUATING',
            score: null,
            createdAt: '2026-11-30T00:00:00Z',
            question: null,
        };
        const completed = { ...pending, status: 'COMPLETED', score: 0 };
        const pagination = { page: 1, limit: 10, total: 1, totalPages: 1 };
        mocks.history
            .mockResolvedValueOnce({ items: [pending], pagination })
            .mockResolvedValue({ items: [completed], pagination });
        const client = renderOverview();
        expect(await screen.findByText('Đang đánh giá')).toBeVisible();
        mocks.stats.mockResolvedValue({
            current: { attempts: 1, questions: 1, averageScore: 0 },
            previous: { attempts: 0, questions: 0, averageScore: null },
            daily: [{ date: '2026-11-30', averageScore: 0 }],
        });
        await act(() =>
            client.refetchQueries({ queryKey: ['practice', 'history'] }),
        );
        expect(
            await screen.findByRole('img', { name: '30/11: 0 trên 10' }),
        ).toBeVisible();
        expect(screen.getByText('0/10')).toBeVisible();
        await waitFor(() => expect(mocks.stats).toHaveBeenCalledTimes(2));
    });
});
