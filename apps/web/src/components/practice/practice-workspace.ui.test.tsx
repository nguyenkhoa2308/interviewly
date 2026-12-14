import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PracticeWorkspace } from './practice-workspace';

const mocks = vi.hoisted(() => ({
    question: vi.fn(),
    catalog: vi.fn(),
    publicQuestion: vi.fn(),
    bookmark: vi.fn(),
    filterOptions: vi.fn(),
    topicGroups: vi.fn(),
    savedSummary: vi.fn(),
    stats: vi.fn(),
    round: vi.fn(),
    submit: vi.fn(),
    history: vi.fn(),
    remove: vi.fn(),
    detail: vi.fn(),
    retry: vi.fn(),
    replace: vi.fn(),
}));
vi.mock('next/navigation', () => ({
    useRouter: () => ({ replace: mocks.replace }),
}));
vi.mock('@/services/question-bank.service', () => ({
    getQuestions: mocks.catalog,
    getQuestion: mocks.publicQuestion,
    bookmarkQuestion: mocks.bookmark,
    getQuestionFilterOptions: mocks.filterOptions,
}));
vi.mock('@/services/practice.service', () => ({
    getPracticeQuestion: mocks.question,
    getPracticeRound: mocks.round,
    getPracticeTopicGroups: mocks.topicGroups,
    getPracticeSavedSummary: mocks.savedSummary,
    getPracticeStats: mocks.stats,
    submitPractice: mocks.submit,
    listPracticeAttempts: mocks.history,
    deletePracticeAttempts: mocks.remove,
    getPracticeAttempt: mocks.detail,
    retryPractice: mocks.retry,
}));

const question = {
    content: 'Giải thích cơ chế.',
    topic: 'Cơ sở dữ liệu',
    category: 'TECHNICAL',
    difficulty: 'MEDIUM',
    contentVersion: 2,
    rubricVersion: 3,
};
const attempt = {
    id: 'attempt-1',
    questionId: 'question-1',
    question,
    status: 'COMPLETED',
    score: 8,
    practiceCount: 2,
    createdAt: '2026-11-30T00:00:00.000Z',
    answer: 'Câu trả lời',
    referenceAnswer: 'Đáp án gốc',
    feedback: { summary: 'Phản hồi cụ thể', strengths: [], improvements: [] },
    canRetry: false,
};
const roundQuestions = [
    {
        id: 'question-1',
        content: 'Câu hỏi về transaction',
        topic: 'Cơ sở dữ liệu',
    },
    { id: 'question-2', content: 'Câu hỏi về index', topic: 'Cơ sở dữ liệu' },
    { id: 'question-3', content: 'Câu hỏi về caching', topic: 'Hệ thống' },
];

function renderPractice(
    props: React.ComponentProps<typeof PracticeWorkspace> = {},
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
) {
    return render(
        <QueryClientProvider client={client}>
            <PracticeWorkspace {...props} />
        </QueryClientProvider>,
    );
}

describe('Practice workspace', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        sessionStorage.removeItem('practice-speech-language');
    });
    beforeEach(() => {
        vi.resetAllMocks();
        mocks.question.mockResolvedValue(question);
        mocks.publicQuestion.mockImplementation((id: string) =>
            Promise.resolve({ id, isBookmarked: false }),
        );
        mocks.bookmark.mockResolvedValue(undefined);
        mocks.filterOptions.mockImplementation((group?: string) =>
            Promise.resolve({
                topics: [{ value: 'Cơ sở dữ liệu', label: 'Cơ sở dữ liệu' }],
                technologies:
                    group === 'data'
                        ? [
                              { value: 'postgresql', label: 'PostgreSQL' },
                              { value: 'redis', label: 'Redis' },
                          ]
                        : [
                              { value: 'react', label: 'React' },
                              { value: 'vue', label: 'Vue.js' },
                          ],
            }),
        );
        mocks.topicGroups.mockResolvedValue([
            { key: 'data', label: 'Cơ sở dữ liệu & AI', count: 13 },
            { key: 'frontend', label: 'Frontend & Web', count: 19 },
        ]);
        mocks.savedSummary.mockResolvedValue({
            saved: 1,
            practiced: 0,
            averageScore: null,
        });
        mocks.stats.mockResolvedValue({
            current: { attempts: 1, questions: 1, averageScore: 8 },
            previous: { attempts: 0, questions: 0, averageScore: null },
            daily: [],
        });
        mocks.catalog.mockResolvedValue({
            items: [
                {
                    ...roundQuestions[0],
                    difficulty: 'MEDIUM',
                    isBookmarked: true,
                },
            ],
            pagination: { page: 1, limit: 8, total: 1, totalPages: 1 },
        });
    });

    it('formats the answer locally and preserves it when switching input modes', async () => {
        const user = userEvent.setup();
        renderPractice({ questionId: 'question-1' });
        const answer = await screen.findByRole('textbox', {
            name: 'Câu trả lời của bạn',
        });
        await user.type(answer, 'transaction');
        (answer as HTMLTextAreaElement).select();
        await user.click(screen.getByRole('button', { name: 'In đậm' }));
        expect(answer).toHaveValue('**transaction**');
        await user.click(
            screen.getByRole('button', { name: 'Trả lời bằng giọng nói' }),
        );
        expect(
            screen.queryByRole('textbox', { name: 'Bản chép lời' }),
        ).not.toBeInTheDocument();
        await user.click(
            screen.getByRole('button', { name: 'Trả lời bằng văn bản' }),
        );
        expect(
            screen.getByRole('textbox', { name: 'Câu trả lời của bạn' }),
        ).toHaveValue('**transaction**');
        expect(mocks.submit).not.toHaveBeenCalled();
    });

    it('bookmarks the active question without submitting the draft', async () => {
        const user = userEvent.setup();
        renderPractice({ questionId: 'question-1' });
        const answer = await screen.findByLabelText('Câu trả lời của bạn');
        await user.type(answer, 'Bản nháp');
        await user.click(screen.getByRole('button', { name: 'Lưu câu hỏi' }));
        expect(
            await screen.findByRole('button', { name: 'Đã lưu' }),
        ).toHaveAttribute('aria-pressed', 'true');
        expect(mocks.bookmark).toHaveBeenCalledExactlyOnceWith('question-1');
        expect(answer).toHaveValue('Bản nháp');
        expect(mocks.submit).not.toHaveBeenCalled();
    });

    it('blocks submission while the microphone starts or listens and retains its transcript', async () => {
        const user = userEvent.setup();
        mocks.submit.mockResolvedValue(attempt);
        const recognitions: TestRecognition[] = [];
        class TestRecognition {
            lang = '';
            onstart?: () => void;
            onend?: () => void;
            onerror?: (event: { error: string }) => void;
            onresult?: (event: { results: { transcript: string }[][] }) => void;
            start() {
                recognitions.push(this);
            }
            stop() {
                this.onend?.();
            }
            abort() {
                this.onend?.();
            }
        }
        vi.stubGlobal('SpeechRecognition', TestRecognition);
        renderPractice({ questionId: 'question-1' });
        await user.type(
            await screen.findByLabelText('Câu trả lời của bạn'),
            'Bản nháp.',
        );
        const submit = screen.getByRole('button', { name: 'Nộp câu trả lời' });
        await user.click(
            screen.getByRole('button', { name: 'Trả lời bằng giọng nói' }),
        );
        await user.click(screen.getByRole('button', { name: 'Bắt đầu ghi' }));
        expect(recognitions[0].lang).toBe('vi-VN');
        expect(submit).toBeDisabled();
        expect(
            screen.getByRole('button', { name: 'Bắt đầu ghi' }),
        ).toBeDisabled();
        expect(
            screen.queryByRole('textbox', { name: 'Bản chép lời' }),
        ).not.toBeInTheDocument();
        act(() => {
            recognitions[0].onstart?.();
            recognitions[0].onresult?.({
                results: [[{ transcript: 'Bản chép lời.' }]],
            });
        });
        const transcript = screen.getByRole('textbox', {
            name: 'Bản chép lời',
        });
        expect(transcript).toHaveAttribute('readonly');
        expect(transcript).toHaveValue('Bản nháp. Bản chép lời.');
        expect(
            screen.getByText('Bản nháp. Bản chép lời.', { selector: 'span' }),
        ).toBeVisible();
        expect(submit).toBeDisabled();
        await user.click(screen.getByRole('button', { name: 'Tạm dừng' }));
        expect(
            screen.getByText('Bản nháp. Bản chép lời.', { selector: 'span' }),
        ).toBeVisible();
        await user.click(screen.getByRole('button', { name: 'Tiếp tục ghi' }));
        expect(recognitions[1].lang).toBe('vi-VN');
        act(() => {
            recognitions[0].onresult?.({
                results: [[{ transcript: 'Kết quả cũ.' }]],
            });
            recognitions[1].onstart?.();
            recognitions[1].onresult?.({
                results: [[{ transcript: 'Đoạn tiếp theo.' }]],
            });
        });
        await user.click(screen.getByRole('button', { name: 'Dừng ghi' }));
        expect(submit).toBeEnabled();
        expect(transcript).not.toHaveAttribute('readonly');
        expect(transcript).toHaveValue(
            'Bản nháp. Bản chép lời. Đoạn tiếp theo.',
        );
        await user.click(
            screen.getByRole('button', { name: /^(Bắt đầu ghi|Ghi tiếp)$/ }),
        );
        expect(transcript).toHaveValue('');
        act(() => {
            recognitions[2].onstart?.();
            recognitions[2].onresult?.({
                results: [[{ transcript: 'Bản thu mới.' }]],
            });
            recognitions[2].onerror?.({ error: 'network' });
        });
        expect(screen.getByRole('alert')).toHaveTextContent(
            'Không kết nối được với dịch vụ chép lời',
        );
        expect(transcript).toHaveValue('Bản thu mới.');
        await user.type(transcript, ' Đã chỉnh.');
        await user.click(
            screen.getByRole('button', { name: 'Trả lời bằng văn bản' }),
        );
        expect(screen.getByLabelText('Câu trả lời của bạn')).toHaveValue(
            'Bản thu mới. Đã chỉnh.',
        );
        expect(mocks.submit).not.toHaveBeenCalled();
        await user.click(
            screen.getByRole('button', { name: 'Trả lời bằng giọng nói' }),
        );
        await user.click(submit);
        expect(mocks.submit).toHaveBeenCalledTimes(1);
        expect(mocks.submit.mock.calls[0][0]).toMatchObject({
            answer: 'Bản thu mới. Đã chỉnh.',
        });
    });

    it('draws microphone levels, pauses the recorder, and plays the local clip after stopping', async () => {
        const user = userEvent.setup();
        const track = Object.assign(new EventTarget(), {
            enabled: true,
            stop: vi.fn(),
        });
        const getTracks = () => [track];
        const getUserMedia = vi
            .fn()
            .mockResolvedValue({ getTracks, getAudioTracks: getTracks });
        const close = vi.fn().mockResolvedValue(undefined);
        let level = 0;
        const analyser = {
            frequencyBinCount: 128,
            getByteFrequencyData: (data: Uint8Array) => data.fill(level),
        };
        const roundRect = vi.fn();
        const paintedOpacities: number[] = [];
        const drawingContext = {
            clearRect: vi.fn(),
            setTransform: vi.fn(),
            beginPath: vi.fn(),
            globalAlpha: 1,
            fill() {
                paintedOpacities.push(this.globalAlpha);
            },
            roundRect,
        };
        const canvas = vi
            .spyOn(HTMLCanvasElement.prototype, 'getContext')
            .mockReturnValue(
                drawingContext as unknown as CanvasRenderingContext2D,
            );
        const width = vi
            .spyOn(HTMLElement.prototype, 'clientWidth', 'get')
            .mockReturnValue(448);
        const height = vi
            .spyOn(HTMLElement.prototype, 'clientHeight', 'get')
            .mockReturnValue(64);
        const createObjectURL = vi.fn().mockReturnValue('blob:practice-answer');
        const revokeObjectURL = vi.fn();
        const OriginalURL = URL;
        vi.stubGlobal(
            'URL',
            class extends OriginalURL {
                static createObjectURL = createObjectURL;
                static revokeObjectURL = revokeObjectURL;
            },
        );
        const oldMediaDevices = Object.getOwnPropertyDescriptor(
            navigator,
            'mediaDevices',
        );
        Object.defineProperty(navigator, 'mediaDevices', {
            configurable: true,
            value: { getUserMedia },
        });
        vi.stubGlobal(
            'AudioContext',
            class {
                resume = vi.fn().mockResolvedValue(undefined);
                close = close;
                createAnalyser = () => analyser;
                createMediaStreamSource = () => ({ connect: vi.fn() });
            },
        );
        vi.stubGlobal(
            'MediaRecorder',
            class {
                state = 'inactive';
                mimeType = 'audio/webm';
                ondataavailable?: (event: { data: Blob }) => void;
                onstop?: () => void;
                start() {
                    this.state = 'recording';
                }
                pause() {
                    this.state = 'paused';
                }
                resume() {
                    this.state = 'recording';
                }
                stop() {
                    this.state = 'inactive';
                    this.ondataavailable?.({
                        data: new Blob(['microphone audio']),
                    });
                    this.onstop?.();
                }
            },
        );
        vi.stubGlobal(
            'OfflineAudioContext',
            class {
                decodeAudioData = vi.fn().mockResolvedValue({
                    duration: 8,
                    getChannelData: () =>
                        Float32Array.from({ length: 128 }, (_, index) =>
                            index < 64 ? 0.2 : 0.4,
                        ),
                });
            },
        );
        try {
            const view = renderPractice({ questionId: 'question-1' });
            await user.click(
                await screen.findByRole('button', {
                    name: 'Trả lời bằng giọng nói',
                }),
            );
            await user.click(
                screen.getByRole('button', { name: 'Bắt đầu ghi' }),
            );
            expect(await screen.findByText('Đang ghi âm…')).toBeVisible();
            expect(getUserMedia).toHaveBeenCalledExactlyOnceWith({
                audio: true,
            });
            expect(roundRect).toHaveBeenCalledWith(
                expect.any(Number),
                expect.any(Number),
                3,
                4,
                2,
            );
            level = 255;
            await waitFor(() =>
                expect(roundRect).toHaveBeenCalledWith(
                    expect.any(Number),
                    expect.any(Number),
                    3,
                    60,
                    2,
                ),
            );
            await user.click(screen.getByRole('button', { name: 'Tạm dừng' }));
            expect(track.enabled).toBe(false);
            expect(
                screen.getByText('Đã tạm dừng', {
                    selector: '[role="status"]',
                }),
            ).toBeVisible();
            expect(
                screen.getByRole('button', { name: 'Kết thúc' }),
            ).toBeEnabled();
            expect(
                screen.getByRole('button', { name: 'Nộp câu trả lời' }),
            ).toBeDisabled();
            await user.click(
                screen.getByRole('button', { name: 'Tiếp tục ghi' }),
            );
            expect(track.enabled).toBe(true);
            roundRect.mockClear();
            await user.click(screen.getByRole('button', { name: 'Dừng ghi' }));
            const audio = view.container.querySelector('audio')!;
            expect(audio).toHaveAttribute('src', 'blob:practice-answer');
            expect(audio).not.toHaveAttribute('controls');
            await waitFor(() =>
                expect(
                    roundRect.mock.calls.some(
                        (bar) => bar[2] === 3 && bar[3] > 4,
                    ),
                ).toBe(true),
            );
            const seek = screen.getByRole('slider', { name: 'Vị trí phát' });
            expect(seek).toHaveAttribute('max', '8');
            const play = vi
                .spyOn(audio, 'play')
                .mockImplementation(async () => {
                    Object.defineProperty(audio, 'paused', {
                        configurable: true,
                        value: false,
                    });
                    fireEvent.play(audio);
                });
            const pause = vi.spyOn(audio, 'pause').mockImplementation(() => {
                Object.defineProperty(audio, 'paused', {
                    configurable: true,
                    value: true,
                });
                fireEvent.pause(audio);
            });
            await user.click(screen.getByRole('button', { name: 'Nghe lại' }));
            expect(play).toHaveBeenCalledOnce();
            audio.currentTime = 4;
            paintedOpacities.length = 0;
            fireEvent.timeUpdate(audio);
            expect(seek).toHaveAttribute('aria-valuetext', '00:04 trên 00:08');
            expect(paintedOpacities).toEqual([
                ...Array(32).fill(1),
                ...Array(32).fill(0.23),
            ]);
            fireEvent.change(seek, { target: { value: '6' } });
            expect(audio.currentTime).toBe(6);
            await user.click(
                screen.getByRole('button', { name: 'Tạm dừng phát' }),
            );
            expect(pause).toHaveBeenCalledOnce();
            expect(createObjectURL).toHaveBeenCalledWith(
                expect.objectContaining({ type: 'audio/webm' }),
            );
            expect(track.stop).toHaveBeenCalledOnce();
            expect(close).toHaveBeenCalledOnce();
            expect(mocks.submit).not.toHaveBeenCalled();

            const transcript = screen.getByRole('textbox', {
                name: 'Bản chép lời',
            });
            await user.type(transcript, 'Giữ nội dung này.');
            const lateTrack = { stop: vi.fn() };
            let resolveMicrophone!: (stream: {
                getTracks: () => (typeof lateTrack)[];
            }) => void;
            getUserMedia.mockReturnValueOnce(
                new Promise((resolve) => {
                    resolveMicrophone = resolve;
                }),
            );
            await user.click(
                screen.getByRole('button', { name: 'Ghi âm lại' }),
            );
            expect(
                screen.getByRole('button', { name: 'Đang mở micro…' }),
            ).toBeDisabled();
            expect(view.container.querySelector('audio')).not.toBeNull();
            expect(transcript).toHaveValue('Giữ nội dung này.');
            expect(
                screen.getByRole('button', { name: 'Nộp câu trả lời' }),
            ).toBeDisabled();
            await user.click(
                screen.getByRole('button', { name: 'Trả lời bằng văn bản' }),
            );
            await act(async () =>
                resolveMicrophone({ getTracks: () => [lateTrack] }),
            );
            expect(lateTrack.stop).toHaveBeenCalledOnce();
            expect(close).toHaveBeenCalledTimes(2);
            await user.click(
                screen.getByRole('button', { name: 'Trả lời bằng giọng nói' }),
            );
            await user.click(
                screen.getByRole('button', { name: 'Ghi âm lại' }),
            );
            await screen.findByText('Đang ghi âm…');
            expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith(
                'blob:practice-answer',
            );
            expect(
                screen.getByRole('textbox', { name: 'Bản chép lời' }),
            ).toHaveValue('');
            act(() => {
                track.dispatchEvent(new Event('ended'));
            });
            expect(
                await screen.findByRole('button', { name: 'Nghe lại' }),
            ).toBeVisible();
            expect(track.stop).toHaveBeenCalledTimes(2);
            expect(close).toHaveBeenCalledTimes(3);
            view.unmount();
        } finally {
            if (oldMediaDevices)
                Object.defineProperty(
                    navigator,
                    'mediaDevices',
                    oldMediaDevices,
                );
            else Reflect.deleteProperty(navigator, 'mediaDevices');
            canvas.mockRestore();
            width.mockRestore();
            height.mockRestore();
        }
    });

    it('chooses the first question and keeps the topic and difficulty inside Practice', async () => {
        const user = userEvent.setup();
        mocks.round.mockResolvedValue({ items: roundQuestions.slice(0, 2) });
        renderPractice({ source: 'topics' });
        const group = await screen.findByRole('combobox', {
            name: 'Chủ đề',
        });
        expect(mocks.catalog).toHaveBeenCalledWith(
            expect.objectContaining({ topicGroup: undefined }),
        );
        await user.click(group);
        await user.click(
            await screen.findByRole('option', { name: /Cơ sở dữ liệu & AI/ }),
        );
        expect(group).toHaveTextContent('Cơ sở dữ liệu & AI');
        const postgres = await screen.findByRole('button', {
            name: 'PostgreSQL',
        });
        await user.click(postgres);
        await user.click(screen.getByRole('button', { name: 'Redis' }));
        expect(postgres).toHaveAttribute('aria-pressed', 'true');
        expect(mocks.filterOptions).toHaveBeenLastCalledWith('data');
        await user.click(screen.getByRole('radio', { name: 'Trung bình' }));
        await user.click(screen.getByRole('radio', { name: 'Chưa luyện' }));
        await user.click(
            await screen.findByRole('button', {
                name: 'Luyện tập: Câu hỏi về transaction',
            }),
        );
        expect(
            await screen.findByRole('heading', { name: 'Câu 1/2' }),
        ).toBeVisible();
        expect(mocks.catalog).toHaveBeenLastCalledWith(
            expect.objectContaining({
                topicGroup: 'data',
                technologies: ['postgresql', 'redis'],
                difficulty: 'MEDIUM',
                practiced: false,
                page: 1,
            }),
        );
        expect(mocks.round).toHaveBeenCalledWith({
            mode: 'topic',
            sort: 'NEWEST',
            topicGroup: 'data',
            technologies: ['postgresql', 'redis'],
            difficulty: 'MEDIUM',
            practiced: false,
            firstQuestionId: 'question-1',
        });
        expect(mocks.replace).not.toHaveBeenCalled();
        expect(mocks.submit).not.toHaveBeenCalled();
    });

    it('starts a full topic round beyond the current list page', async () => {
        const user = userEvent.setup();
        const items = Array.from({ length: 12 }, (_, index) => ({
            ...roundQuestions[0],
            id: `question-${index + 1}`,
            content: `Câu luyện ${index + 1}`,
            difficulty: 'MEDIUM',
            isBookmarked: false,
        }));
        mocks.catalog.mockResolvedValue({
            items: items.slice(0, 8),
            pagination: { page: 1, limit: 8, total: 12, totalPages: 2 },
        });
        mocks.round.mockResolvedValue({ items });
        renderPractice({ source: 'topics' });
        await user.click(
            await screen.findByRole('combobox', {
                name: 'Chủ đề',
            }),
        );
        await user.click(
            await screen.findByRole('option', { name: /Cơ sở dữ liệu & AI/ }),
        );
        await user.type(
            screen.getByRole('textbox', { name: 'Tìm theo nội dung câu hỏi' }),
            'Câu luyện',
        );
        await waitFor(() =>
            expect(mocks.catalog).toHaveBeenLastCalledWith(
                expect.objectContaining({ page: 1, search: 'Câu luyện' }),
            ),
        );
        await user.click(
            await screen.findByRole('button', { name: 'Luyện tất cả 12 câu' }),
        );
        expect(
            await screen.findByRole('heading', { name: 'Câu 1/12' }),
        ).toBeVisible();
        expect(mocks.round).toHaveBeenCalledWith({
            mode: 'topic',
            sort: 'NEWEST',
            topicGroup: 'data',
            search: 'Câu luyện',
        });
        await user.click(screen.getByText('Danh sách câu', { exact: false }));
        await user.click(screen.getByRole('button', { name: /Câu luyện 12/ }));
        expect(
            screen.getByRole('heading', { name: 'Câu 12/12' }),
        ).toBeVisible();
        expect(mocks.submit).not.toHaveBeenCalled();
    });

    it('selects technologies from the chosen practice topic in a floating menu', async () => {
        const user = userEvent.setup();
        mocks.round.mockResolvedValue({ items: roundQuestions });
        renderPractice({ setup: true });
        await user.click(
            screen.getByRole('radio', { name: /Chủ đề tùy chọn/ }),
        );
        await user.click(screen.getByRole('combobox', { name: 'Chủ đề' }));
        await user.click(
            await screen.findByRole('option', { name: 'Frontend & Web' }),
        );
        await user.click(
            screen.getByRole('button', { name: 'Công nghệ: Tất cả công nghệ' }),
        );
        const menu = await screen.findByRole('dialog', {
            name: 'Chọn công nghệ',
        });
        expect(menu.closest('form')).toBeNull();
        const search = within(menu).getByRole('searchbox', {
            name: 'Tìm công nghệ',
        });
        await user.type(search, 'react');
        await user.click(
            await within(menu).findByRole('checkbox', { name: 'React' }),
        );
        expect(
            within(menu).queryByRole('checkbox', { name: 'Vue.js' }),
        ).not.toBeInTheDocument();
        await user.clear(search);
        await user.click(
            within(menu).getByRole('checkbox', { name: 'Vue.js' }),
        );
        await user.click(
            within(menu).getByRole('button', { name: 'Hoàn tất' }),
        );
        const reopen = screen.getByRole('button', {
            name: 'Công nghệ: 2 công nghệ đã chọn',
        });
        expect(reopen).toHaveAttribute('aria-expanded', 'false');
        await user.click(reopen);
        expect(
            await screen.findByRole('checkbox', { name: 'React' }),
        ).toBeChecked();
        await user.keyboard('{Escape}');
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        await waitFor(() => expect(reopen).toHaveFocus());
        expect(screen.getByText('React, Vue.js')).toBeVisible();
        await user.click(
            screen.getByRole('button', { name: 'Bắt đầu luyện tập' }),
        );
        expect(
            await screen.findByRole('heading', { name: 'Câu 1/3' }),
        ).toBeVisible();
        expect(mocks.round).toHaveBeenCalledWith({
            topicGroup: 'frontend',
            technologies: ['react', 'vue'],
            size: 5,
        });
        expect(mocks.filterOptions).toHaveBeenCalledWith('frontend');
    });

    it('clears technology filters when changing the topic', async () => {
        const user = userEvent.setup();
        mocks.round.mockResolvedValue({ items: roundQuestions });
        renderPractice({ setup: true });
        const summary = screen.getByText(
            '5 câu hỏi · Tất cả độ khó · Tất cả chủ đề',
        );
        const topicSlot = document.querySelector('button[aria-label="Chủ đề"]');
        expect(topicSlot?.closest('[inert]')).toBeInTheDocument();
        expect(
            screen.queryByRole('combobox', { name: 'Chủ đề' }),
        ).not.toBeInTheDocument();
        await user.click(
            screen.getByRole('radio', { name: /Chủ đề tùy chọn/ }),
        );
        const topic = screen.getByRole('combobox', { name: 'Chủ đề' });
        expect(topic).toBe(topicSlot);
        await user.click(topic);
        await user.click(
            await screen.findByRole('option', { name: 'Frontend & Web' }),
        );
        await user.click(
            screen.getByRole('button', { name: 'Công nghệ: Tất cả công nghệ' }),
        );
        await user.click(
            await screen.findByRole('checkbox', { name: 'React' }),
        );
        await user.click(screen.getByRole('button', { name: 'Hoàn tất' }));
        await user.click(topic);
        await user.click(
            await screen.findByRole('option', { name: 'Cơ sở dữ liệu & AI' }),
        );
        expect(summary).toHaveTextContent(
            'Cơ sở dữ liệu & AI · Tất cả công nghệ',
        );
        await user.click(
            screen.getByRole('button', { name: 'Công nghệ: Tất cả công nghệ' }),
        );
        expect(
            await screen.findByRole('checkbox', { name: 'PostgreSQL' }),
        ).not.toBeChecked();
        expect(
            screen.queryByRole('checkbox', { name: 'React' }),
        ).not.toBeInTheDocument();
        await user.keyboard('{Escape}');
        await user.click(
            screen.getByRole('button', { name: 'Bắt đầu luyện tập' }),
        );
        await waitFor(() =>
            expect(mocks.round).toHaveBeenCalledWith({
                topicGroup: 'data',
                size: 5,
            }),
        );
        expect(mocks.filterOptions).toHaveBeenLastCalledWith('data');
    });

    it('starts with all topics and technologies when custom filters are left empty', async () => {
        const user = userEvent.setup();
        mocks.round.mockResolvedValue({ items: roundQuestions });
        renderPractice({ setup: true });
        await user.click(
            screen.getByRole('radio', { name: /Chủ đề tùy chọn/ }),
        );
        expect(
            screen.getByRole('combobox', { name: 'Chủ đề' }),
        ).toHaveTextContent('Tất cả chủ đề');
        expect(
            screen.getByRole('button', { name: 'Công nghệ: Tất cả công nghệ' }),
        ).toBeDisabled();
        await user.click(
            screen.getByRole('button', { name: 'Bắt đầu luyện tập' }),
        );
        await waitFor(() =>
            expect(mocks.round).toHaveBeenCalledWith({ size: 5 }),
        );
        expect(mocks.filterOptions).not.toHaveBeenCalled();
    });

    it('starts a random session after choosing scope, difficulty and length', async () => {
        const user = userEvent.setup();
        mocks.round.mockResolvedValue({ items: roundQuestions });
        renderPractice({ setup: true });
        const breadcrumb = screen.getByRole('navigation', {
            name: 'Breadcrumb',
        });
        expect(
            within(breadcrumb).getByRole('link', { name: 'Practice' }),
        ).toHaveAttribute('href', '/practice');
        expect(
            within(breadcrumb).getByText('Luyện tập ngẫu nhiên'),
        ).toHaveAttribute('aria-current', 'page');
        expect(
            screen.getByRole('heading', {
                level: 1,
                name: 'Luyện tập ngẫu nhiên',
            }),
        ).toBeVisible();
        expect(mocks.round).not.toHaveBeenCalled();
        await user.click(
            screen.getByRole('switch', {
                name: /Chỉ lấy câu hỏi chưa từng luyện/,
            }),
        );
        await user.click(screen.getByRole('radio', { name: 'Khó' }));
        await user.click(screen.getByRole('radio', { name: '3 câu' }));
        await user.click(
            screen.getByRole('button', { name: 'Bắt đầu luyện tập' }),
        );
        expect(
            await screen.findByRole('heading', { name: 'Câu 1/3' }),
        ).toBeVisible();
        expect(mocks.round).toHaveBeenCalledWith({
            practiced: false,
            difficulty: 'HARD',
            size: 3,
        });
        expect(mocks.submit).not.toHaveBeenCalled();
    });

    it('browses bookmarked questions and starts a saved-only round', async () => {
        const user = userEvent.setup();
        mocks.round.mockResolvedValue({ items: roundQuestions.slice(0, 1) });
        renderPractice({ source: 'saved' });
        await user.click(
            await screen.findByRole('button', {
                name: 'Luyện tập: Câu hỏi về transaction',
            }),
        );
        expect(
            await screen.findByRole('heading', { name: 'Câu 1/1' }),
        ).toBeVisible();
        expect(mocks.catalog).toHaveBeenCalledWith(
            expect.objectContaining({ bookmarked: true }),
        );
        expect(mocks.round).toHaveBeenCalledWith({
            saved: true,
            firstQuestionId: 'question-1',
        });
        expect(mocks.submit).not.toHaveBeenCalled();
    });

    it('submits only on user action and reuses the ID after a failed request', async () => {
        const user = userEvent.setup();
        mocks.submit
            .mockRejectedValueOnce(new Error('Mất kết nối'))
            .mockResolvedValueOnce(attempt);
        renderPractice({ questionId: attempt.questionId });
        const input = await screen.findByLabelText('Câu trả lời của bạn');
        const submit = screen.getByRole('button', { name: 'Nộp câu trả lời' });
        expect(submit).toBeDisabled();
        expect(mocks.submit).not.toHaveBeenCalled();
        expect(screen.queryByText('Đáp án tham khảo')).not.toBeInTheDocument();
        await user.type(input, attempt.answer);
        await user.click(submit);
        expect(await screen.findByRole('alert')).toHaveTextContent(
            'Mất kết nối',
        );
        expect(input).toHaveValue(attempt.answer);
        await user.click(submit);
        await waitFor(() =>
            expect(mocks.replace).toHaveBeenCalledWith(
                '/practice?attempt=attempt-1',
            ),
        );
        expect(mocks.submit.mock.calls[1][0]).toEqual(
            mocks.submit.mock.calls[0][0],
        );
        expect(mocks.submit.mock.calls[0][0]).toMatchObject({
            contentVersion: 2,
            rubricVersion: 3,
            answer: attempt.answer,
        });
    });

    it('renders saved history with a link to the original attempt', async () => {
        mocks.history.mockResolvedValue({
            items: [attempt],
            pagination: { page: 1, limit: 10, total: 11, totalPages: 2 },
        });
        renderPractice();
        expect(
            await screen.findByRole('link', { name: 'Xem lượt luyện tập' }),
        ).toHaveAttribute('href', '/practice?attempt=attempt-1');
        expect(
            within(
                screen.getByRole('table', { name: 'Lịch sử luyện tập' }),
            ).getByText('8/10'),
        ).toBeInTheDocument();
        expect(mocks.submit).not.toHaveBeenCalled();
    });

    it('confirms and deletes a single attempt, then refreshes history and stats', async () => {
        const user = userEvent.setup();
        const pagination = { page: 1, limit: 10, total: 1, totalPages: 1 };
        mocks.history
            .mockResolvedValueOnce({ items: [attempt], pagination })
            .mockResolvedValue({
                items: [],
                pagination: { ...pagination, total: 0, totalPages: 0 },
            });
        mocks.remove.mockResolvedValue({ deleted: 1 });
        const client = new QueryClient();
        const unseenKey = [
            'question-bank',
            'list',
            { practiced: false, page: 1 },
        ];
        const savedSummaryKey = ['practice', 'saved-summary'];
        const savedListKey = [
            'question-bank',
            'list',
            { bookmarked: true, page: 1 },
        ];
        client.setQueryData(unseenKey, { items: [] });
        client.setQueryData(savedSummaryKey, { saved: 1, practiced: 1 });
        client.setQueryData(savedListKey, { items: [] });
        renderPractice({}, client);
        await user.click(
            await screen.findByRole('button', { name: 'Xóa lượt luyện tập' }),
        );
        const dialog = screen.getByRole('dialog');
        expect(mocks.remove).not.toHaveBeenCalled();
        await user.click(
            within(dialog).getByRole('button', { name: 'Xác nhận xóa' }),
        );
        await waitFor(() =>
            expect(mocks.remove).toHaveBeenCalledWith(
                {
                    scope: 'selected',
                    ids: [attempt.id],
                },
                expect.anything(),
            ),
        );
        expect(
            await screen.findByRole('heading', {
                name: 'Chưa có lịch sử luyện tập',
            }),
        ).toBeVisible();
        expect(mocks.stats).toHaveBeenCalledTimes(2);
        expect(client.getQueryState(unseenKey)?.isInvalidated).toBe(true);
        expect(client.getQueryState(savedSummaryKey)?.isInvalidated).toBe(true);
        expect(client.getQueryState(savedListKey)?.isInvalidated).toBe(true);
    });

    it('distinguishes an empty filtered period from an empty history', async () => {
        mocks.history.mockImplementation((_page, filters) =>
            Promise.resolve({
                items: filters.days ? [] : [attempt],
                pagination: {
                    page: 1,
                    limit: 10,
                    total: filters.days ? 0 : 1,
                    totalPages: filters.days ? 0 : 1,
                },
            }),
        );
        const user = userEvent.setup();
        renderPractice();
        expect(
            await screen.findByText(
                'Chưa có lượt luyện tập phù hợp với bộ lọc',
            ),
        ).toBeVisible();
        await user.click(
            screen.getByRole('button', { name: 'Xem mọi lượt luyện tập' }),
        );
        expect(await screen.findByText(question.content)).toBeVisible();
    });

    it('clears selection on search and page changes and recovers after deleting the last row on page two', async () => {
        const user = userEvent.setup();
        const secondAttempt = {
            ...attempt,
            id: 'attempt-2',
            question: { ...question, content: 'So sánh Redis và PostgreSQL' },
        };
        let deleted = false;
        mocks.history.mockImplementation((page, filters) =>
            Promise.resolve({
                items: filters.search
                    ? []
                    : page === 2
                      ? [secondAttempt]
                      : [attempt],
                pagination: {
                    page,
                    limit: 10,
                    total: filters.search ? 0 : deleted ? 10 : 11,
                    totalPages: filters.search ? 0 : deleted ? 1 : 2,
                },
            }),
        );
        mocks.remove
            .mockRejectedValueOnce(new Error('Mất kết nối'))
            .mockImplementationOnce(async () => {
                deleted = true;
                return { deleted: 1 };
            });
        renderPractice();
        await user.click(
            await screen.findByRole('checkbox', {
                name: /Chọn lượt luyện tập/,
            }),
        );
        const search = screen.getByRole('searchbox');
        await user.type(search, 'không khớp');
        expect(
            await screen.findByText(
                'Không tìm thấy lượt luyện tập khớp từ khóa',
            ),
        ).toBeVisible();
        await user.clear(search);
        expect(
            await screen.findByRole('checkbox', {
                name: /Chọn lượt luyện tập/,
            }),
        ).not.toBeChecked();
        await user.click(
            screen.getByRole('checkbox', { name: /Chọn lượt luyện tập/ }),
        );
        await user.click(screen.getByRole('button', { name: 'Sau' }));
        expect(
            await screen.findByText(secondAttempt.question.content),
        ).toBeVisible();
        expect(
            screen.getByRole('checkbox', { name: /Chọn lượt luyện tập/ }),
        ).not.toBeChecked();
        await user.click(
            screen.getByRole('button', { name: 'Xóa lượt luyện tập' }),
        );
        const dialog = within(screen.getByRole('dialog'));
        await user.click(dialog.getByRole('button', { name: 'Xác nhận xóa' }));
        expect(await dialog.findByRole('alert')).toHaveTextContent(
            'Mất kết nối',
        );
        await user.click(dialog.getByRole('button', { name: 'Xác nhận xóa' }));
        expect(await screen.findByText(question.content)).toBeVisible();
        expect(
            screen.queryByText(secondAttempt.question.content),
        ).not.toBeInTheDocument();
        expect(mocks.remove).toHaveBeenLastCalledWith(
            { scope: 'selected', ids: [secondAttempt.id] },
            expect.anything(),
        );
    });

    it('debounces a history search from page two and uses the server result and total', async () => {
        const user = userEvent.setup();
        const matched = {
            ...attempt,
            id: 'match',
            question: {
                ...question,
                content: 'Câu hỏi từ trang khác về PostgreSQL',
            },
        };
        mocks.history.mockImplementation((page, filters) =>
            Promise.resolve({
                items: filters.search ? [matched] : [attempt],
                pagination: {
                    page,
                    limit: 10,
                    total: filters.search ? 12 : 21,
                    totalPages: filters.search ? 2 : 3,
                },
            }),
        );
        renderPractice();
        await user.click(await screen.findByRole('button', { name: 'Sau' }));
        await waitFor(() =>
            expect(mocks.history).toHaveBeenLastCalledWith(2, { days: 30 }),
        );
        await user.type(screen.getByRole('searchbox'), 'PostgreSQL');
        expect(await screen.findByText(matched.question.content)).toBeVisible();
        expect(screen.getByText('12 kết quả tìm kiếm')).toBeVisible();
        expect(
            mocks.history.mock.calls.filter(([, filters]) => filters.search),
        ).toEqual([[1, { days: 30, search: 'PostgreSQL' }]]);
        await user.click(screen.getByRole('button', { name: 'Sau' }));
        await waitFor(() =>
            expect(mocks.history).toHaveBeenLastCalledWith(2, {
                days: 30,
                search: 'PostgreSQL',
            }),
        );
    });

    it('deletes only checked attempts and explicitly confirms deleting all', async () => {
        const user = userEvent.setup();
        mocks.history.mockResolvedValue({
            items: [
                attempt,
                { ...attempt, id: 'attempt-2' },
                { ...attempt, id: 'attempt-3' },
            ],
            pagination: { page: 1, limit: 10, total: 3, totalPages: 1 },
        });
        mocks.remove.mockResolvedValue({ deleted: 2 });
        renderPractice();
        const rows = await screen.findAllByRole('checkbox', {
            name: /Chọn lượt luyện tập/,
        });
        await user.click(rows[0]);
        await user.click(rows[2]);
        await user.click(
            screen.getByRole('button', { name: 'Xóa đã chọn (2)' }),
        );
        await user.click(
            within(screen.getByRole('dialog')).getByRole('button', {
                name: 'Xác nhận xóa',
            }),
        );
        await waitFor(() =>
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
        );
        expect(mocks.remove).toHaveBeenNthCalledWith(
            1,
            {
                scope: 'selected',
                ids: [attempt.id, 'attempt-3'],
            },
            expect.anything(),
        );
        await user.click(screen.getByRole('button', { name: 'Xóa toàn bộ' }));
        expect(
            screen.getByText(/kể cả các lượt nằm ngoài bộ lọc/),
        ).toBeVisible();
        await user.click(
            within(screen.getByRole('dialog')).getByRole('button', {
                name: 'Xóa toàn bộ lịch sử',
            }),
        );
        await waitFor(() =>
            expect(mocks.remove).toHaveBeenNthCalledWith(
                2,
                { scope: 'all' },
                expect.anything(),
            ),
        );
    });

    it('keeps the round in the workspace through feedback, jumps, drafts and recap', async () => {
        const user = userEvent.setup();
        let finishEvaluation!: (result: typeof attempt) => void;
        const evaluation = new Promise<typeof attempt>((resolve) => {
            finishEvaluation = resolve;
        });
        mocks.round.mockResolvedValue({ items: roundQuestions });
        mocks.question.mockImplementation((id: string) =>
            Promise.resolve({
                ...question,
                ...roundQuestions.find((item) => item.id === id),
            }),
        );
        mocks.submit.mockReturnValue(evaluation);
        mocks.detail.mockResolvedValue(attempt);
        renderPractice({ round: true });
        const answer = await screen.findByLabelText('Câu trả lời của bạn');
        expect(screen.getByRole('heading', { name: 'Câu 1/3' })).toBeVisible();
        expect(mocks.submit).not.toHaveBeenCalled();
        await user.type(answer, attempt.answer);
        await user.click(
            screen.getByRole('button', { name: 'Nộp câu trả lời' }),
        );
        expect(screen.getByText('Đang gửi câu trả lời…')).toBeVisible();
        expect(
            screen.getByRole('button', { name: 'Kết thúc phiên' }),
        ).toBeDisabled();
        finishEvaluation(attempt);
        expect(await screen.findByText('Phản hồi cụ thể')).toBeVisible();
        expect(mocks.replace).not.toHaveBeenCalled();
        await user.click(screen.getByRole('button', { name: 'Câu tiếp theo' }));
        expect(screen.getByRole('heading', { name: 'Câu 2/3' })).toBeVisible();
        const second = await screen.findByLabelText('Câu trả lời của bạn');
        expect(second).toHaveValue('');
        await user.type(second, 'Câu trả lời đang viết');
        await user.click(screen.getByText('Danh sách câu', { exact: false }));
        await user.click(
            screen.getByRole('button', { name: /Câu hỏi về caching/ }),
        );
        expect(screen.getByRole('heading', { name: 'Câu 3/3' })).toBeVisible();
        await user.click(
            await screen.findByRole('button', { name: 'Câu trước' }),
        );
        expect(screen.getByRole('heading', { name: 'Câu 2/3' })).toHaveFocus();
        expect(await screen.findByLabelText('Câu trả lời của bạn')).toHaveValue(
            'Câu trả lời đang viết',
        );
        await user.click(
            screen.getByRole('button', { name: 'Kết thúc phiên' }),
        );
        const endDialog = within(screen.getByRole('dialog'));
        expect(
            endDialog.getByText(/Các câu đã nộp vẫn được lưu/),
        ).toBeVisible();
        await user.click(endDialog.getByRole('button', { name: 'Hủy' }));
        expect(screen.getByLabelText('Câu trả lời của bạn')).toHaveValue(
            'Câu trả lời đang viết',
        );
        await user.click(
            screen.getByRole('button', { name: 'Kết thúc phiên' }),
        );
        await user.click(
            within(screen.getByRole('dialog')).getByRole('button', {
                name: 'Xem tổng kết',
            }),
        );
        expect(
            screen.getByRole('heading', { name: 'Tổng kết buổi luyện tập' }),
        ).toBeVisible();
        expect(screen.getByText('Đã gửi 1/3 câu.')).toBeVisible();
        await user.click(screen.getByRole('button', { name: 'Xem kết quả' }));
        expect(await screen.findByText('Phản hồi cụ thể')).toBeVisible();
        await user.click(screen.getByRole('button', { name: 'Về tổng kết' }));
        await user.click(
            screen.getByRole('button', { name: 'Tiếp tục luyện tập' }),
        );
        expect(await screen.findByLabelText('Câu trả lời của bạn')).toHaveValue(
            'Câu trả lời đang viết',
        );
        expect(mocks.submit).toHaveBeenCalledTimes(1);
        expect(mocks.round).toHaveBeenCalledTimes(1);
    });

    it('reuses the submission ID after an uncertain response and a question switch', async () => {
        const user = userEvent.setup();
        mocks.round.mockResolvedValue({ items: roundQuestions.slice(0, 2) });
        mocks.submit
            .mockRejectedValueOnce(new Error('Mất kết nối'))
            .mockResolvedValueOnce(attempt);
        mocks.detail.mockResolvedValue(attempt);
        renderPractice({ round: true });
        await user.type(
            await screen.findByLabelText('Câu trả lời của bạn'),
            attempt.answer,
        );
        await user.click(
            screen.getByRole('button', { name: 'Nộp câu trả lời' }),
        );
        expect(await screen.findByRole('alert')).toHaveTextContent(
            'Mất kết nối',
        );
        await user.click(screen.getByText('Danh sách câu', { exact: false }));
        await user.click(
            screen.getByRole('button', { name: /Câu hỏi về index/ }),
        );
        await user.click(
            screen.getByRole('button', { name: /Câu hỏi về transaction/ }),
        );
        await user.click(
            screen.getByRole('button', { name: 'Nộp câu trả lời' }),
        );
        expect(await screen.findByText('Phản hồi cụ thể')).toBeVisible();
        expect(mocks.submit.mock.calls[1][0]).toEqual(
            mocks.submit.mock.calls[0][0],
        );
    });

    it('handles a short round and counts a repeated answer as one question in recap', async () => {
        const user = userEvent.setup();
        const client = new QueryClient();
        const unseenKey = [
            'question-bank',
            'list',
            { practiced: false, page: 1 },
        ];
        client.setQueryData(unseenKey, { items: [question] });
        const repeated = { ...attempt, id: 'attempt-2', score: 9 };
        mocks.round.mockResolvedValue({ items: roundQuestions.slice(0, 1) });
        mocks.submit
            .mockResolvedValueOnce(attempt)
            .mockResolvedValueOnce(repeated);
        mocks.detail.mockImplementation((id: string) =>
            Promise.resolve(id === repeated.id ? repeated : attempt),
        );
        renderPractice({ round: true }, client);
        await user.type(
            await screen.findByLabelText('Câu trả lời của bạn'),
            attempt.answer,
        );
        await user.click(
            screen.getByRole('button', { name: 'Nộp câu trả lời' }),
        );
        await user.click(
            await screen.findByRole('button', { name: 'Luyện lại câu này' }),
        );
        const answer = await screen.findByLabelText('Câu trả lời của bạn');
        expect(answer).toHaveValue('');
        await user.type(answer, attempt.answer);
        await user.click(
            screen.getByRole('button', { name: 'Nộp câu trả lời' }),
        );
        await user.click(
            await screen.findByRole('button', { name: 'Xem tổng kết' }),
        );
        expect(screen.getByText('Đã gửi 1/1 câu.')).toBeVisible();
        expect(mocks.submit.mock.calls[1][0].attemptId).not.toBe(
            mocks.submit.mock.calls[0][0].attemptId,
        );
        expect(
            client.getQueryData(['practice', 'attempt', attempt.id]),
        ).toEqual(attempt);
        expect(client.getQueryState(unseenKey)?.isInvalidated).toBe(true);
        expect(mocks.round).toHaveBeenCalledTimes(1);
        await user.click(screen.getByRole('button', { name: 'Xem kết quả' }));
        expect(await screen.findByText('9 / 10')).toBeVisible();
        expect(
            screen.getByText('Lần luyện').nextElementSibling,
        ).toHaveTextContent('2');
    });

    it('keeps round setup retryable and shows an empty catalog without submitting', async () => {
        const user = userEvent.setup();
        mocks.round
            .mockRejectedValueOnce(new Error('Offline'))
            .mockResolvedValueOnce({ items: [] });
        renderPractice({ round: true });
        await user.click(
            await screen.findByRole('button', { name: 'Thử lại' }),
        );
        expect(
            await screen.findByRole('heading', {
                name: 'Chưa có câu hỏi để luyện tập',
            }),
        ).toBeVisible();
        expect(mocks.question).not.toHaveBeenCalled();
        expect(mocks.submit).not.toHaveBeenCalled();
    });

    it('retries failed feedback and preserves the previous answer', async () => {
        const user = userEvent.setup();
        mocks.detail.mockResolvedValue({
            ...attempt,
            status: 'FAILED',
            score: null,
            feedback: null,
            referenceAnswer: null,
            canRetry: true,
        });
        mocks.retry.mockResolvedValue(attempt);
        renderPractice({ attemptId: attempt.id });
        await user.click(
            await screen.findByRole('button', { name: 'Thử lại đánh giá' }),
        );
        expect(await screen.findByText('Phản hồi cụ thể')).toBeInTheDocument();
        expect(screen.getByText(attempt.answer)).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Luyện lại' })).toHaveAttribute(
            'href',
            '/practice?question=question-1',
        );
        expect(mocks.retry).toHaveBeenCalledExactlyOnceWith(attempt.id);
        expect(mocks.submit).not.toHaveBeenCalled();
    });

    it('refreshes practice totals when a result changes from evaluating to completed', async () => {
        const client = new QueryClient();
        const statsKey = ['practice', 'stats', 30];
        client.setQueryData(statsKey, { attempts: 0 });
        mocks.detail.mockResolvedValueOnce({
            ...attempt,
            status: 'EVALUATING',
            score: null,
            feedback: null,
        });
        mocks.detail.mockResolvedValue(attempt);
        renderPractice({ attemptId: attempt.id }, client);
        expect(await screen.findByText('Đang đánh giá')).toBeVisible();
        expect(
            await screen.findByText('Phản hồi cụ thể', {}, { timeout: 4500 }),
        ).toBeVisible();
        expect(client.getQueryState(statsKey)?.isInvalidated).toBe(true);
    });

    it('shows the available count and confirms a shorter round without creating an attempt', async () => {
        const user = userEvent.setup();
        mocks.round.mockResolvedValue({ items: roundQuestions.slice(0, 1) });
        renderPractice({ setup: true });
        expect(
            await screen.findByText(/Có 1 câu phù hợp\. Phiên sẽ ngắn hơn/),
        ).toBeVisible();
        await user.dblClick(
            screen.getByRole('button', { name: 'Bắt đầu luyện tập' }),
        );
        expect(
            await screen.findByText('Có 1 câu phù hợp trong số 5 câu đã chọn.'),
        ).toBeVisible();
        expect(screen.getByRole('progressbar')).toHaveAttribute(
            'aria-valuenow',
            '0',
        );
        expect(mocks.round).toHaveBeenCalledTimes(1);
        expect(mocks.submit).not.toHaveBeenCalled();
    });

    it('starts a fresh unseen round instead of reusing its cached questions', async () => {
        const user = userEvent.setup();
        const client = new QueryClient();
        const params = { practiced: false, size: 5 };
        client.setQueryData(['practice', 'round', params], {
            items: roundQuestions,
        });
        mocks.round.mockResolvedValue({ items: roundQuestions.slice(1, 2) });
        renderPractice({ setup: true }, client);

        await user.click(
            screen.getByRole('switch', { name: /chưa từng luyện/i }),
        );
        await user.click(
            screen.getByRole('button', { name: 'Bắt đầu luyện tập' }),
        );

        expect(
            await screen.findByRole('heading', { name: 'Câu 1/1' }),
        ).toBeVisible();
        await waitFor(() =>
            expect(mocks.question).toHaveBeenCalledExactlyOnceWith(
                roundQuestions[1].id,
            ),
        );
        expect(mocks.round).toHaveBeenCalledExactlyOnceWith(params);
    });
});
