import { expect, test } from '@playwright/test';

test('keeps Saved active across reload and browser history', async ({
    page,
}) => {
    await page.context().addCookies([
        {
            name: 'access_token',
            value: 'playwright-session',
            domain: 'localhost',
            path: '/',
            httpOnly: true,
        },
    ]);
    await page.route('http://localhost:2308/api/v1/**', async (route) => {
        const headers = {
            'access-control-allow-origin': 'http://localhost:3100',
            'access-control-allow-credentials': 'true',
        };
        const path = new URL(route.request().url()).pathname;
        let data: unknown;
        if (path.endsWith('/auth/me')) {
            data = {
                id: 'user-1',
                fullName: 'Test User',
                role: 'USER',
                status: 'ACTIVE',
                onboardingCompletedAt: '2026-09-01T00:00:00Z',
            };
        } else if (path.endsWith('/practice/saved-summary')) {
            data = { saved: 0, practiced: 0, averageScore: null };
        } else if (path.endsWith('/questions/filter-options')) {
            data = { topics: [], technologies: [] };
        } else if (
            path.endsWith('/questions/bookmarks') ||
            path.endsWith('/practice/attempts')
        ) {
            data = {
                items: [],
                pagination: { page: 1, limit: 8, total: 0, totalPages: 0 },
            };
        }
        await route.fulfill({
            headers,
            status: data ? 200 : 404,
            json: { success: Boolean(data), data },
        });
    });

    await page.goto('/saved');
    const heading = page.getByRole('heading', { name: 'Câu hỏi đã lưu' });
    await expect(heading).toBeVisible();
    await page.reload();
    await expect(heading).toBeVisible();
    await page.goto('/practice?view=saved');
    await expect(heading).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/saved$/);
    await expect(heading).toBeVisible();
    const openNavigation = page.getByRole('button', {
        name: 'Mở thanh điều hướng',
    });
    if (await openNavigation.isVisible()) await openNavigation.click();
    await expect(
        page.getByRole('link', { name: 'Saved', exact: true }),
    ).toHaveAttribute('aria-current', 'page');
});

test('searches all saved pages and recovers after unsaving the last row', async ({
    page,
}) => {
    await page.context().addCookies([
        {
            name: 'access_token',
            value: 'playwright-session',
            domain: 'localhost',
            path: '/',
            httpOnly: true,
        },
    ]);
    const questions = Array.from({ length: 9 }, (_, index) => ({
        id: `550e8400-e29b-41d4-a716-44665544000${index}`,
        content:
            index === 8 ? 'PostgreSQL MVCC' : `React question ${index + 1}`,
        topic: index === 8 ? 'PostgreSQL' : 'React',
        difficulty: index === 8 ? 'HARD' : 'EASY',
        category: 'TECHNICAL',
        isBookmarked: true,
    }));
    const requests: URLSearchParams[] = [];
    let deletes = 0;
    const roundRequests: URLSearchParams[] = [];
    let attemptSubmissions = 0;
    await page.route('http://localhost:2308/api/v1/**', async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        const headers = {
            'access-control-allow-origin': 'http://localhost:3100',
            'access-control-allow-credentials': 'true',
            'access-control-allow-methods': 'GET, DELETE, OPTIONS',
            'access-control-allow-headers':
                request.headers()['access-control-request-headers'] ?? '',
        };
        if (request.method() === 'OPTIONS')
            return route.fulfill({ headers, status: 204 });
        let data: unknown;
        if (request.method() === 'POST' && url.pathname.endsWith('/attempts')) {
            attemptSubmissions += 1;
        }
        if (url.pathname.endsWith('/auth/me'))
            data = {
                id: 'user-1',
                fullName: 'Test User',
                role: 'USER',
                status: 'ACTIVE',
                onboardingCompletedAt: '2026-09-01T00:00:00Z',
            };
        else if (url.pathname.endsWith('/practice/saved-summary'))
            data = { saved: questions.length, practiced: 1, averageScore: 7 };
        else if (url.pathname.endsWith('/practice/round')) {
            roundRequests.push(url.searchParams);
            data = {
                items: [
                    { ...questions[0], contentVersion: 1, rubricVersion: 1 },
                ],
            };
        } else if (url.pathname.endsWith('/questions/filter-options'))
            data = { topics: [], technologies: [] };
        else if (url.pathname.endsWith('/questions/bookmarks')) {
            const query = url.searchParams;
            requests.push(query);
            const currentPage = Number(query.get('page'));
            const search = query.get('search')?.toLowerCase() ?? '';
            const difficulty = query.get('difficulty');
            const matching = questions.filter(
                (question) =>
                    question.content.toLowerCase().includes(search) &&
                    (!difficulty || question.difficulty === difficulty),
            );
            data = {
                items: matching
                    .slice((currentPage - 1) * 8, currentPage * 8)
                    .map((question) => ({
                        question,
                        practice:
                            question === questions[0]
                                ? { practiced: true, latestScore: 7 }
                                : { practiced: false, latestScore: null },
                    })),
                pagination: {
                    page: currentPage,
                    limit: 8,
                    total: matching.length,
                    totalPages: Math.ceil(matching.length / 8),
                },
            };
        } else if (
            request.method() === 'DELETE' &&
            url.pathname.endsWith('/bookmark')
        ) {
            const questionId = url.pathname.split('/').at(-2);
            const index = questions.findIndex(
                (question) => question.id === questionId,
            );
            if (index !== -1) questions.splice(index, 1);
            deletes += 1;
            data = { questionId, bookmarked: false };
        } else if (
            url.pathname.endsWith('/practice/questions/' + questions[0].id)
        ) {
            data = { ...questions[0], contentVersion: 1, rubricVersion: 1 };
        } else if (url.pathname.endsWith('/' + questions[8]?.id)) {
            data = { ...questions[8], referenceAnswer: 'Snapshot isolation' };
        }
        await route.fulfill({
            headers,
            status: data ? 200 : 404,
            json: { success: Boolean(data), data },
        });
    });

    await page.goto('/saved');
    const search = page.getByRole('textbox', {
        name: 'Tìm trong câu hỏi đã lưu',
    });
    const question = page.getByRole('button', {
        name: 'PostgreSQL MVCC',
        exact: true,
    });
    await expect(question).toHaveCount(0);
    await search.fill('MVCC');
    await expect(question).toBeVisible();
    await page.getByRole('combobox', { name: 'Độ khó' }).click();
    await page.getByRole('option', { name: 'Khó', exact: true }).click();
    await expect
        .poll(() =>
            requests.some(
                (query) =>
                    query.get('search') === 'MVCC' &&
                    query.get('difficulty') === 'HARD' &&
                    query.get('page') === '1',
            ),
        )
        .toBe(true);
    await question.click();
    const dialog = page.getByRole('dialog');
    await expect(
        dialog.getByRole('link', { name: 'Luyện tập', exact: true }),
    ).toHaveAttribute('href', `/practice?question=${questions[8].id}`);
    await page.keyboard.press('Escape');
    await expect(question).toBeFocused();
    await page.getByRole('button', { name: 'Xóa bộ lọc', exact: true }).click();
    await page.getByRole('button', { name: 'Sau', exact: true }).click();
    await expect(question).toBeVisible();
    await page
        .getByRole('button', { name: 'Bỏ lưu: PostgreSQL MVCC', exact: true })
        .click();
    await expect(
        page.getByRole('button', { name: 'React question 1', exact: true }),
    ).toBeVisible();
    await expect(
        page.getByRole('heading', { name: '8 câu hỏi', exact: true }),
    ).toBeVisible();
    expect(deletes).toBe(1);
    await expect(
        page.getByRole('definition').filter({ hasText: /^8$/ }),
    ).toBeVisible();
    await page
        .getByRole('button', {
            name: 'Luyện lại: React question 1',
            exact: true,
        })
        .click();
    await expect(
        page.getByRole('heading', { name: 'React question 1', exact: true }),
    ).toBeVisible();
    expect(roundRequests).toHaveLength(1);
    expect(roundRequests[0].get('firstQuestionId')).toBe(questions[0].id);
    expect(roundRequests[0].get('saved')).toBe('true');
    expect(attemptSubmissions).toBe(0);
});
