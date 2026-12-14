import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { createQuestionIntegrityDatabase } from './helpers/postgres-migration-harness';

const configuredDatabaseUrl = process.env.QUESTION_INTEGRITY_TEST_DATABASE_URL;
const adminDatabaseUrl = process.env.QUESTION_INTEGRITY_TEST_ADMIN_DATABASE_URL;
const describeWithDatabase =
    configuredDatabaseUrl || adminDatabaseUrl ? describe : describe.skip;

describeWithDatabase('question publication integrity (PostgreSQL)', () => {
    let client: pg.Client;
    let databaseUrl: string;
    let disposeDatabase: (() => Promise<void>) | undefined;

    beforeAll(async () => {
        databaseUrl = configuredDatabaseUrl ?? '';
        if (adminDatabaseUrl) {
            const database =
                await createQuestionIntegrityDatabase(adminDatabaseUrl);
            databaseUrl = database.databaseUrl;
            disposeDatabase = database.dispose;
        }
        client = new pg.Client({ connectionString: databaseUrl });
        await client.connect();
    });

    afterAll(async () => {
        await client.end();
        await disposeDatabase?.();
    });

    it.each(['UPDATE', 'INSERT', 'DELETE'] as const)(
        'serializes publication against concurrent child %s',
        async (operation) => {
            const questionId = await createReadyQuestion(client);
            const publisher = new pg.Client({ connectionString: databaseUrl });
            const editor = new pg.Client({ connectionString: databaseUrl });
            await Promise.all([publisher.connect(), editor.connect()]);

            try {
                await publisher.query('BEGIN');
                await publisher.query(
                    'SELECT id FROM questions WHERE id = $1 FOR UPDATE',
                    [questionId],
                );

                await editor.query('BEGIN');
                let settled = false;
                const mutation = mutateChild(editor, questionId, operation)
                    .then(() => ({ accepted: true, code: undefined }))
                    .catch((error: { code?: string }) => ({
                        accepted: false,
                        code: error.code,
                    }))
                    .finally(() => {
                        settled = true;
                    });

                await new Promise((resolve) => setTimeout(resolve, 75));
                expect(settled).toBe(false);

                await publisher.query(
                    `UPDATE questions SET publication_status = 'PUBLISHED'
                     WHERE id = $1`,
                    [questionId],
                );
                await publisher.query('COMMIT');

                const result = await mutation;
                expect(result).toEqual({ accepted: false, code: '55000' });
                await editor.query('ROLLBACK');
            } finally {
                await Promise.all([publisher.end(), editor.end()]);
            }
        },
    );

    it('makes a child mutation win before publication and exposes its new version', async () => {
        const questionId = await createReadyQuestion(client);
        const publisher = new pg.Client({ connectionString: databaseUrl });
        const editor = new pg.Client({ connectionString: databaseUrl });
        await Promise.all([publisher.connect(), editor.connect()]);

        try {
            const before = await questionVersion(client, questionId);
            await editor.query('BEGIN');
            await editor.query(
                `UPDATE question_key_points SET description = 'Committed concurrent edit'
                 WHERE question_id = $1`,
                [questionId],
            );

            await publisher.query('BEGIN');
            let locked = false;
            const parentLock = publisher
                .query('SELECT id FROM questions WHERE id = $1 FOR UPDATE', [
                    questionId,
                ])
                .then(() => {
                    locked = true;
                });
            await new Promise((resolve) => setTimeout(resolve, 75));
            expect(locked).toBe(false);

            await editor.query('COMMIT');
            await parentLock;
            const after = await questionVersion(publisher, questionId);
            expect(after).toBe(before + 1);
            await expect(
                publisher.query(
                    `UPDATE questions SET publication_status = 'PUBLISHED'
                     WHERE id = $1 AND content_version = $2`,
                    [questionId, after],
                ),
            ).rejects.toMatchObject({ code: '23514' });
            await publisher.query('ROLLBACK');
            const invalidated = await client.query(
                `SELECT review_status, approved_content_version, approved_rubric_version
                 FROM questions WHERE id = $1`,
                [questionId],
            );
            expect(invalidated.rows[0]).toEqual({
                review_status: 'DRAFT',
                approved_content_version: null,
                approved_rubric_version: null,
            });
        } finally {
            await Promise.all([publisher.end(), editor.end()]);
        }
    });

    it('rejects direct child and content mutation after publication', async () => {
        const questionId = await createReadyQuestion(client);
        await client.query(
            `UPDATE questions SET publication_status = 'PUBLISHED' WHERE id = $1`,
            [questionId],
        );

        await expect(
            client.query(
                `UPDATE question_sources SET title = 'Forbidden'
                 WHERE question_id = $1`,
                [questionId],
            ),
        ).rejects.toMatchObject({ code: '55000' });
        await expect(
            client.query(
                `INSERT INTO question_key_points
                    (question_id, key, description, sort_order)
                 VALUES ($1, 'forbidden', 'Forbidden', 99)`,
                [questionId],
            ),
        ).rejects.toMatchObject({ code: '55000' });
        await expect(
            client.query(
                `DELETE FROM question_key_points WHERE question_id = $1`,
                [questionId],
            ),
        ).rejects.toMatchObject({ code: '55000' });
        await expect(
            client.query(
                `UPDATE questions SET content = 'Forbidden' WHERE id = $1`,
                [questionId],
            ),
        ).rejects.toMatchObject({ code: '55000' });
    });

    it('rejects direct USER review evidence and keeps review events append-only', async () => {
        const questionId = await createReadyQuestion(client);
        const event = await client.query<{ id: string }>(
            `SELECT id FROM question_review_events
             WHERE question_id = $1 AND action = 'APPROVE'`,
            [questionId],
        );
        await expect(
            client.query(
                `UPDATE question_review_events SET reason = 'forged' WHERE id = $1`,
                [event.rows[0].id],
            ),
        ).rejects.toMatchObject({ code: '55000' });
        await expect(
            client.query('DELETE FROM question_review_events WHERE id = $1', [
                event.rows[0].id,
            ]),
        ).rejects.toMatchObject({ code: '55000' });

        await client.query(
            `UPDATE questions SET content = content || ' changed' WHERE id = $1`,
            [questionId],
        );
        const versions = await questionVersions(client, questionId);
        const userId = randomUUID();
        await client.query(
            `INSERT INTO users (id, email, password_hash, full_name)
             VALUES ($1, $2, 'test', 'Normal User')`,
            [userId, `${userId}@example.test`],
        );
        await expect(
            client.query(
                `INSERT INTO question_review_events
                    (question_id, actor_user_id, action, previous_status, new_status,
                     content_version, rubric_version)
                 VALUES ($1, $2, 'START_REVIEW', 'DRAFT', 'IN_REVIEW', $3, $4)`,
                [
                    questionId,
                    userId,
                    versions.content_version,
                    versions.rubric_version,
                ],
            ),
        ).rejects.toMatchObject({ code: '42501' });
    });

    it('rejects approve and publish in one transaction and rolls review evidence back', async () => {
        const questionId = await createReadyQuestion(client);
        await client.query(
            `UPDATE questions SET content = content || ' changed' WHERE id = $1`,
            [questionId],
        );
        const versions = await questionVersions(client, questionId);
        const actorId = '50000000-0000-4000-8000-000000000005';
        await applyReviewTransition(client, {
            questionId,
            actorId,
            action: 'START_REVIEW',
            previousStatus: 'DRAFT',
            newStatus: 'IN_REVIEW',
            ...versions,
        });
        const before = await client.query<{ count: string }>(
            'SELECT count(*) FROM question_review_events WHERE question_id = $1',
            [questionId],
        );
        await client.query('BEGIN');
        try {
            await client.query(
                `INSERT INTO question_review_events
                    (question_id, actor_user_id, action, previous_status, new_status,
                     content_version, rubric_version)
                 VALUES ($1, $2, 'APPROVE', 'IN_REVIEW', 'APPROVED', $3, $4)`,
                [
                    questionId,
                    actorId,
                    versions.content_version,
                    versions.rubric_version,
                ],
            );
            await expect(
                client.query(
                    `UPDATE questions SET review_status = 'APPROVED',
                        approved_content_version = content_version,
                        approved_rubric_version = rubric_version,
                        reviewed_at = CURRENT_TIMESTAMP,
                        publication_status = 'PUBLISHED'
                     WHERE id = $1`,
                    [questionId],
                ),
            ).rejects.toMatchObject({ code: '23514' });
        } finally {
            await client.query('ROLLBACK');
        }
        const after = await client.query<{ count: string }>(
            'SELECT count(*) FROM question_review_events WHERE question_id = $1',
            [questionId],
        );
        expect(after.rows[0].count).toBe(before.rows[0].count);
        const state = await client.query(
            'SELECT review_status, publication_status FROM questions WHERE id = $1',
            [questionId],
        );
        expect(state.rows[0]).toEqual({
            review_status: 'IN_REVIEW',
            publication_status: 'DRAFT',
        });

        await client.query('BEGIN');
        try {
            await client.query(
                `INSERT INTO question_review_events
                    (question_id, actor_user_id, action, previous_status, new_status,
                     content_version, rubric_version)
                 VALUES ($1, $2, 'APPROVE', 'IN_REVIEW', 'APPROVED', $3, $4)`,
                [
                    questionId,
                    actorId,
                    versions.content_version,
                    versions.rubric_version,
                ],
            );
            await client.query(
                `UPDATE questions SET review_status = 'APPROVED',
                    approved_content_version = content_version,
                    approved_rubric_version = rubric_version,
                    reviewed_at = CURRENT_TIMESTAMP
                 WHERE id = $1`,
                [questionId],
            );
            await expect(
                client.query(
                    `UPDATE questions SET publication_status = 'PUBLISHED'
                     WHERE id = $1`,
                    [questionId],
                ),
            ).rejects.toMatchObject({ code: '23514' });
        } finally {
            await client.query('ROLLBACK');
        }
        const finalState = await client.query(
            'SELECT review_status, publication_status FROM questions WHERE id = $1',
            [questionId],
        );
        expect(finalState.rows[0]).toEqual({
            review_status: 'IN_REVIEW',
            publication_status: 'DRAFT',
        });
    });

    it('rejects stale approval bindings and invalidates approval after parent mutations', async () => {
        const contentQuestionId = await createReadyQuestion(client);
        await expect(
            client.query(
                `UPDATE questions
                 SET approved_content_version = approved_content_version + 1
                 WHERE id = $1`,
                [contentQuestionId],
            ),
        ).rejects.toMatchObject({ code: '23514' });
        const contentBefore = await questionVersions(client, contentQuestionId);
        await client.query(
            `UPDATE questions SET explanation = explanation || ' revised'
             WHERE id = $1`,
            [contentQuestionId],
        );
        const contentAfter = await client.query(
            `SELECT review_status, content_version, rubric_version,
                    approved_content_version, approved_rubric_version
             FROM questions WHERE id = $1`,
            [contentQuestionId],
        );
        expect(contentAfter.rows[0]).toEqual({
            review_status: 'DRAFT',
            content_version: contentBefore.content_version + 1,
            rubric_version: contentBefore.rubric_version,
            approved_content_version: null,
            approved_rubric_version: null,
        });

        const rubricQuestionId = await createReadyQuestion(client);
        const rubricBefore = await questionVersions(client, rubricQuestionId);
        await client.query(
            `UPDATE questions
             SET evaluation_rubric = evaluation_rubric || '{"revision":2}'::jsonb
             WHERE id = $1`,
            [rubricQuestionId],
        );
        const rubricAfter = await client.query(
            `SELECT review_status, content_version, rubric_version,
                    approved_content_version, approved_rubric_version
             FROM questions WHERE id = $1`,
            [rubricQuestionId],
        );
        expect(rubricAfter.rows[0]).toEqual({
            review_status: 'DRAFT',
            content_version: rubricBefore.content_version + 1,
            rubric_version: rubricBefore.rubric_version + 1,
            approved_content_version: null,
            approved_rubric_version: null,
        });
    });

    it('rejects approval when the persisted rubric weights are invalid', async () => {
        const questionId = await createReadyQuestion(client);
        await client.query(
            `UPDATE questions
             SET evaluation_rubric = jsonb_set(evaluation_rubric, '{criteria,0,weight}', '50'::jsonb)
             WHERE id = $1`,
            [questionId],
        );
        const versions = await questionVersions(client, questionId);
        const actorId = '50000000-0000-4000-8000-000000000005';
        await applyReviewTransition(client, {
            questionId,
            actorId,
            action: 'START_REVIEW',
            previousStatus: 'DRAFT',
            newStatus: 'IN_REVIEW',
            ...versions,
        });
        await expect(
            client.query(
                `INSERT INTO question_review_events
                    (question_id, actor_user_id, action, previous_status, new_status,
                     content_version, rubric_version)
                 VALUES ($1, $2, 'APPROVE', 'IN_REVIEW', 'APPROVED', $3, $4)`,
                [
                    questionId,
                    actorId,
                    versions.content_version,
                    versions.rubric_version,
                ],
            ),
        ).rejects.toMatchObject({ code: '23514' });
    });

    it('allows legacy metadata-neutral updates but rejects legacy content changes', async () => {
        const legacyId = '20000000-0000-4000-8000-000000000002';
        await expect(
            client.query(
                'UPDATE questions SET updated_at = CURRENT_TIMESTAMP WHERE id = $1',
                [legacyId],
            ),
        ).resolves.toMatchObject({ rowCount: 1 });
        await expect(
            client.query('UPDATE questions SET content = $2 WHERE id = $1', [
                legacyId,
                'Forbidden legacy edit',
            ]),
        ).rejects.toMatchObject({ code: '55000' });
    });

    it('increments content version once per parent and child statement', async () => {
        const questionId = await createReadyQuestion(client);
        const before = await questionVersion(client, questionId);
        await client.query(
            `INSERT INTO question_key_points
                (question_id, key, description, sort_order)
             VALUES ($1, 'bulk-a', 'Bulk A', 10), ($1, 'bulk-b', 'Bulk B', 11)`,
            [questionId],
        );
        expect(await questionVersion(client, questionId)).toBe(before + 1);

        await client.query(
            `UPDATE question_key_points SET description = description || ' updated'
             WHERE question_id = $1`,
            [questionId],
        );
        expect(await questionVersion(client, questionId)).toBe(before + 2);

        await client.query(
            `UPDATE question_key_points SET description = description
             WHERE question_id = $1`,
            [questionId],
        );
        expect(await questionVersion(client, questionId)).toBe(before + 2);

        const versionsBeforeRubric = await questionVersions(client, questionId);
        await client.query(
            `UPDATE questions
             SET evaluation_rubric = evaluation_rubric || '{"revision":2}'::jsonb
             WHERE id = $1`,
            [questionId],
        );
        expect(await questionVersions(client, questionId)).toEqual({
            content_version: versionsBeforeRubric.content_version + 1,
            rubric_version: versionsBeforeRubric.rubric_version + 1,
        });
    });

    it('preserves legacy Question, bookmark and attempt relations', async () => {
        const preserved = await client.query(
            `SELECT
                EXISTS(SELECT 1 FROM questions WHERE id = '20000000-0000-4000-8000-000000000002') AS question,
                EXISTS(SELECT 1 FROM question_bookmarks WHERE id = '30000000-0000-4000-8000-000000000003') AS bookmark,
                EXISTS(SELECT 1 FROM practice_attempts WHERE id = '40000000-0000-4000-8000-000000000004') AS attempt`,
        );
        expect(preserved.rows[0]).toEqual({
            question: true,
            bookmark: true,
            attempt: true,
        });
    });
});

async function createReadyQuestion(client: pg.Client): Promise<string> {
    const questionId = randomUUID();
    const topicId = randomUUID();
    const actorId = '50000000-0000-4000-8000-000000000005';
    await client.query(
        `INSERT INTO users (id, email, password_hash, full_name, role)
         VALUES ($1, 'question-review-admin@example.test', 'test', 'Review Admin', 'ADMIN')
         ON CONFLICT (id) DO NOTHING`,
        [actorId],
    );
    await client.query(
        `INSERT INTO question_topics (id, key, name)
         VALUES ($1, $2, 'Concurrency')`,
        [topicId, `verification.${questionId}`],
    );
    await client.query(
        `INSERT INTO questions (
            id, external_key, content, reference_answer, explanation, category,
            topic, primary_topic_id, difficulty, target_role,
            content_version, rubric_version, evaluation_rubric
         ) VALUES (
            $1, $2, 'Concurrency question', 'Reference answer', 'Explanation',
            'TECHNICAL', 'Concurrency', $3, 'MEDIUM', 'Backend Developer',
            1, 1, $4::jsonb
         )`,
        [
            questionId,
            `verification.${questionId}`,
            topicId,
            JSON.stringify(rubric()),
        ],
    );
    await client.query(
        `INSERT INTO question_key_points
            (question_id, key, description, sort_order)
         VALUES ($1, 'primary-evidence', 'Primary evidence', 0)`,
        [questionId],
    );
    await client.query(
        `INSERT INTO question_sources
            (question_id, url, title, source_type, accessed_at)
         VALUES ($1, $2, 'Verification source', 'OFFICIAL_DOCUMENTATION', CURRENT_TIMESTAMP)`,
        [questionId, `https://example.invalid/${questionId}`],
    );
    const versions = await questionVersions(client, questionId);
    await applyReviewTransition(client, {
        questionId,
        actorId,
        action: 'START_REVIEW',
        previousStatus: 'DRAFT',
        newStatus: 'IN_REVIEW',
        ...versions,
    });
    await applyReviewTransition(client, {
        questionId,
        actorId,
        action: 'APPROVE',
        previousStatus: 'IN_REVIEW',
        newStatus: 'APPROVED',
        ...versions,
    });
    return questionId;
}

async function applyReviewTransition(
    client: pg.Client,
    input: {
        questionId: string;
        actorId: string;
        action: string;
        previousStatus: string;
        newStatus: string;
        content_version: number;
        rubric_version: number;
    },
) {
    await client.query('BEGIN');
    try {
        await client.query(
            `INSERT INTO question_review_events
                (question_id, actor_user_id, action, previous_status, new_status,
                 content_version, rubric_version)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [
                input.questionId,
                input.actorId,
                input.action,
                input.previousStatus,
                input.newStatus,
                input.content_version,
                input.rubric_version,
            ],
        );
        await client.query(
            `UPDATE questions SET review_status = $2::question_review_status_enum,
                reviewed_at = CASE WHEN $2::question_review_status_enum IN ('APPROVED', 'CHANGES_REQUESTED', 'REJECTED')
                    THEN CURRENT_TIMESTAMP ELSE reviewed_at END,
                approved_content_version = CASE WHEN $2::question_review_status_enum = 'APPROVED' THEN content_version ELSE NULL END,
                approved_rubric_version = CASE WHEN $2::question_review_status_enum = 'APPROVED' THEN rubric_version ELSE NULL END
             WHERE id = $1`,
            [input.questionId, input.newStatus],
        );
        await client.query('COMMIT');
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    }
}

function mutateChild(
    client: pg.Client,
    questionId: string,
    operation: 'UPDATE' | 'INSERT' | 'DELETE',
) {
    if (operation === 'INSERT') {
        return client.query(
            `INSERT INTO question_sources
                (question_id, url, title, source_type, accessed_at)
             VALUES ($1, $2, 'Concurrent insert', 'OFFICIAL_DOCUMENTATION', CURRENT_TIMESTAMP)`,
            [questionId, `https://example.invalid/concurrent/${randomUUID()}`],
        );
    }
    if (operation === 'DELETE') {
        return client.query(
            'DELETE FROM question_key_points WHERE question_id = $1',
            [questionId],
        );
    }
    return client.query(
        `UPDATE question_key_points SET description = 'Concurrent update'
         WHERE question_id = $1`,
        [questionId],
    );
}

async function questionVersion(client: pg.Client, questionId: string) {
    const result = await client.query<{ content_version: number }>(
        'SELECT content_version FROM questions WHERE id = $1',
        [questionId],
    );
    return result.rows[0].content_version;
}

async function questionVersions(client: pg.Client, questionId: string) {
    const result = await client.query<{
        content_version: number;
        rubric_version: number;
    }>(
        `SELECT content_version, rubric_version
         FROM questions WHERE id = $1`,
        [questionId],
    );
    return result.rows[0];
}

function rubric() {
    return {
        schemaVersion: 1,
        rubricVersion: 1,
        evaluationMode: 'SEMANTIC_EVIDENCE',
        instructions: 'Evaluate semantic evidence.',
        criteria: [
            {
                key: 'primary-evidence',
                description: 'Explains the primary evidence.',
                weight: 100,
                expectedEvidence: ['Primary evidence is explained.'],
                missingEvidenceGuidance: 'Missing evidence is incomplete.',
                incorrectEvidenceGuidance: 'Incorrect evidence is wrong.',
                misconceptionIndicators: [],
                acceptableAlternatives: [],
            },
        ],
    };
}
