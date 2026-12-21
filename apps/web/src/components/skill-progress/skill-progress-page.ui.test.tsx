import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SkillProgressPage } from './skill-progress-page';

const mocks = vi.hoisted(() => ({ getData: vi.fn(), push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('@/lib/api-client', () => ({ getData: mocks.getData }));

const id = 'topic-0123456789abcdef01234567';
const skill = {
    id,
    label: 'PostgreSQL',
    kind: 'topic',
    current: { score: 0, count: 2, confidence: 'MEDIUM' },
    previous: { score: null, count: 0, confidence: 'INSUFFICIENT' },
    delta: null,
};
const overview = {
    skills: [skill],
    days: 30,
    bounds: {
        currentStart: '2026-11-14T17:00:00Z',
        previousStart: '2026-10-15T17:00:00Z',
        through: '2026-12-14T04:00:00Z',
    },
    activity: {
        current: { interviews: 0, practice: 2 },
        previous: { interviews: 0, practice: 0 },
    },
};

function show(component: React.ReactElement) {
    const query = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    return render(
        <QueryClientProvider client={query}>{component}</QueryClientProvider>,
    );
}

describe('Skill Progress', () => {
    beforeEach(() => vi.resetAllMocks());
    it.each(['skills', 'progress'] as const)(
        'paginates five profile rows on %s',
        async (view) => {
            mocks.getData.mockResolvedValueOnce({
                data: {
                    ...overview,
                    skills: Array.from({ length: 6 }, (_, i) => ({
                        ...skill,
                        id: id + i,
                        label: 'Topic ' + i,
                        current: skill.previous,
                    })),
                },
            });
            show(<SkillProgressPage view={view} days={30} />);
            expect(await screen.findByText('Topic 4')).toBeInTheDocument();
            expect(screen.queryByText('Topic 5')).not.toBeInTheDocument();
            fireEvent.click(screen.getByLabelText('Sau'));
            expect(screen.getByText('Topic 5')).toBeInTheDocument();
            expect(screen.queryByText('Topic 4')).not.toBeInTheDocument();
        },
    );
    it('matches JD requirements without treating missing evidence as zero', async () => {
        mocks.getData.mockImplementation(async (path: string) => ({
            data: path.endsWith('/targets')
                ? [
                      {
                          id: 'jd',
                          title: 'Backend',
                          requirements: [
                              { label: 'postgresql', required: true },
                              { label: 'Redis', required: false },
                          ],
                      },
                  ]
                : overview,
        }));
        show(<SkillProgressPage days={30} view="gap" />);
        expect(await screen.findByText(/0\/10 · 2/)).toBeInTheDocument();
        expect(screen.getByText('Redis').closest('li')).toHaveTextContent(
            'Chưa có bằng chứng',
        );
        expect(
            screen.getByText(
                /Có điểm: 1 · Ít bằng chứng: 0 · Chưa có bằng chứng: 0/,
            ),
        ).toBeInTheDocument();
        expect(screen.getAllByText('Tìm câu hỏi')[1]).toHaveAttribute(
            'href',
            '/questions?q=Redis',
        );
    });
    it('renders a radar for three scored skills in one group', async () => {
        mocks.getData.mockResolvedValueOnce({
            data: {
                ...overview,
                skills: ['SQL', 'React', 'Git'].map((label) => ({
                    ...skill,
                    label,
                    id: label,
                })),
            },
        });
        show(<SkillProgressPage days={30} view="skills" />);
        expect(
            await screen.findByText(/Thang điểm 10 · 3/),
        ).toBeInTheDocument();
    });

    it('renders measured zero and links to evidence; handles empty data independently', async () => {
        mocks.getData.mockResolvedValueOnce({ data: overview });
        const rendered = show(<SkillProgressPage days={30} view="skills" />);
        expect(await screen.findAllByText('0/10')).toHaveLength(2);
        expect(
            screen.getAllByRole('link', { name: 'PostgreSQL' })[0],
        ).toHaveAttribute('href', `/skill-progress/${id}?days=30`);
        rendered.unmount();

        mocks.getData.mockResolvedValueOnce({
            data: { ...overview, skills: [] },
        });
        show(<SkillProgressPage days={7} view="progress" />);
        expect(
            await screen.findByText(
                'Chưa có bằng chứng kỹ năng trong khoảng này.',
            ),
        ).toBeVisible();
        expect(mocks.getData).toHaveBeenLastCalledWith(
            '/skill-progress?days=7',
        );
    });

    it('uses the detail endpoint and links each evidence item to its source', async () => {
        mocks.getData.mockResolvedValue({
            data: {
                skill,
                bounds: overview.bounds,
                timeline: [{ day: '2026-12-14', count: 1, average: 0 }],
                evidence: [
                    {
                        source: 'PRACTICE',
                        sourceId: 'practice-id',
                        score: 0,
                        occurredAt: overview.bounds.through,
                        label: 'Câu hỏi SQL',
                    },
                ],
                pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
            },
        });
        show(<SkillProgressPage days={30} view="progress" id={id} />);
        expect(
            await screen.findByRole('link', { name: /Câu hỏi SQL/ }),
        ).toHaveAttribute('href', '/practice?attempt=practice-id');
        expect(screen.getByText(/0\/10 \(1 căn cứ\)/)).toBeInTheDocument();
        expect(
            screen.getByText('Chưa đủ điều kiện so sánh hai kỳ.'),
        ).toBeVisible();
    });

    it('shows a controlled failure with a retry action', async () => {
        mocks.getData.mockRejectedValue(new Error('Unavailable'));
        show(<SkillProgressPage days={30} view="skills" />);
        expect(await screen.findByRole('alert')).toBeVisible();
        expect(screen.getByRole('button', { name: 'Thử lại' })).toBeEnabled();
    });
});
