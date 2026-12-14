import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import pg from 'pg';
import { createQuestionIntegrityDatabase } from './helpers/postgres-migration-harness';

const adminDatabaseUrl = process.env.ADMIN_REVIEW_TEST_ADMIN_DATABASE_URL;
const describeWithDatabase = adminDatabaseUrl ? describe : describe.skip;
const revisionMigration =
    '20261119120000_add_question_revision_lifecycle_foundation';
const integrityMigration =
    '20261119153000_add_question_revision_integrity_guards';
const publishedQuestionId = '61000000-0000-4000-8000-000000000001';
const adminId = '61000000-0000-4000-8000-000000000002';
const attemptId = '61000000-0000-4000-8000-000000000003';
const bookmarkId = '61000000-0000-4000-8000-000000000004';
const promotedRevisionId = '61000000-0000-4000-8000-000000000006';
const proposalRevisionId = '61000000-0000-4000-8000-000000000005';
const approvedRevisionId = '61000000-0000-4000-8000-000000000007';

describeWithDatabase('Question revision lifecycle foundation migration', () => {
    let client: pg.Client;
    let reviewer: pg.Client;
    let runtime: pg.Client;
    let dispose: () => Promise<void>;
    let databaseUrl: string;

    beforeAll(async () => {
        const database = await createQuestionIntegrityDatabase(adminDatabaseUrl!, {
            beforeMigration: async (migration, fixtureClient) => {
                if (migration === revisionMigration)
                    await insertPreMigrationFixtures(fixtureClient);
                if (migration === integrityMigration)
                    await insertPromotedFixture(fixtureClient);
            },
        });
        dispose = database.dispose;
        databaseUrl = database.databaseUrl;
        client = new pg.Client({ connectionString: databaseUrl });
        await client.connect();
        for (const name of [
            '00-create-group-roles.sql',
            '10-transfer-application-ownership.sql',
            '20-grant-application-privileges.sql',
            '30-verify-role-isolation.sql',
        ]) {
            const sql = await readFile(
                resolve(process.cwd(), 'prisma', 'roles', name),
                'utf8',
            );
            await client.query(sql.replace(/^\\.*$/gm, ''));
        }
        reviewer = new pg.Client({
            connectionString: urlForRole(databaseUrl, 'interviewly_reviewer'),
        });
        runtime = new pg.Client({
            connectionString: urlForRole(databaseUrl, 'interviewly_runtime'),
        });
        await reviewer.connect();
        await runtime.connect();
    });

    afterAll(async () => {
        await reviewer?.end();
        await runtime?.end();
        await client?.end();
        await dispose?.();
        const cleanup = new pg.Client({ connectionString: adminDatabaseUrl });
        await cleanup.connect();
        await cleanup.query(
            'DROP ROLE IF EXISTS interviewly_runtime, interviewly_importer, interviewly_reviewer, interviewly_migrator, interviewly_owner',
        );
        await cleanup.end();
    });

    it('preserves draft Questions, identifiers and legacy relations without changing lifecycle state', async () => {
        const result = await client.query(`
            SELECT
                (SELECT count(*)::int FROM questions WHERE external_key LIKE 'revision-draft.%') AS drafts,
                (SELECT count(*)::int FROM questions WHERE external_key LIKE 'revision-draft.%' AND review_status = 'DRAFT' AND publication_status = 'DRAFT') AS unchanged_drafts,
                EXISTS(SELECT 1 FROM question_bookmarks WHERE id = $1) AS bookmark,
                EXISTS(SELECT 1 FROM practice_attempts WHERE id = $2) AS attempt,
                (SELECT question_revision_id FROM practice_attempts WHERE id = $2) AS attempt_revision
        `, [bookmarkId, attemptId]);
        expect(result.rows[0]).toEqual({
            drafts: 80,
            unchanged_drafts: 80,
            bookmark: true,
            attempt: true,
            attempt_revision: null,
        });

        const legacy = await client.query(`
            SELECT publication_status, published_revision_id
            FROM questions WHERE id = '20000000-0000-4000-8000-000000000002'
        `);
        expect(legacy.rows[0]).toEqual({
            publication_status: 'PUBLISHED',
            published_revision_id: null,
        });
    });

    it('backfills an exact actor-free immutable baseline for publication-ready content', async () => {
        const baseline = await client.query(`
            SELECT revision.*, question.published_revision_id
            FROM question_revisions revision
            JOIN questions question ON question.id = revision.question_id
            WHERE revision.question_id = $1 AND revision.kind = 'PUBLISHED_BASELINE'
        `, [publishedQuestionId]);
        expect(baseline.rowCount).toBe(1);
        expect(baseline.rows[0]).toMatchObject({
            kind: 'PUBLISHED_BASELINE',
            revision_status: 'BASELINE',
            revision_number: 0,
            base_content_version: baseline.rows[0].content_version,
            base_rubric_version: baseline.rows[0].rubric_version,
            revision_version: 1,
            approved_revision_version: null,
            created_by_user_id: null,
            updated_by_user_id: null,
            content: 'How does a transaction preserve consistency?',
            reference_answer: 'It commits atomically or rolls back.',
            explanation: 'Atomicity prevents partial persistence.',
            primary_topic_key: 'database.transactions',
            key_points_snapshot: [
                {
                    key: 'atomicity',
                    description: 'Explains atomic commit and rollback',
                    sortOrder: 0,
                    isRequired: true,
                },
            ],
        });
        expect(baseline.rows[0].published_revision_id).toBe(
            baseline.rows[0].id,
        );
        expect(baseline.rows[0].sources_snapshot).toHaveLength(1);
        expect(baseline.rows[0].sources_snapshot[0]).toMatchObject({
            url: 'https://www.postgresql.org/docs/current/tutorial-transactions.html',
            title: 'Transactions',
            publisher: 'PostgreSQL',
            sourceType: 'OFFICIAL_DOCUMENTATION',
            license: null,
        });
        expect(baseline.rows[0].sources_snapshot[0].accessedAt).toBeTruthy();
        await expect(
            client.query(
                'UPDATE question_revisions SET content = content || $2 WHERE id = $1',
                [baseline.rows[0].id, ' changed'],
            ),
        ).rejects.toMatchObject({ code: '55000' });
    });

    it('represents proposals independently and enforces revision numbering and one active proposal', async () => {
        const baseline = await client.query(
            `SELECT * FROM question_revisions WHERE question_id = $1 AND kind = 'PUBLISHED_BASELINE'`,
            [publishedQuestionId],
        );
        await client.query(
            `INSERT INTO question_revisions (
                id, question_id, content_version, rubric_version, kind,
                revision_status, revision_number, base_content_version,
                base_rubric_version, revision_version, external_key, content,
                context, reference_answer, explanation, category, topic,
                primary_topic_key, primary_topic_name, difficulty, target_role,
                experience_level, evaluation_rubric, key_points_snapshot,
                sources_snapshot, created_by_user_id, updated_by_user_id
             ) SELECT $1, question_id, content_version, rubric_version, 'PROPOSAL',
                'DRAFT', 1, content_version, rubric_version, 1, external_key,
                content || ' proposed', context, reference_answer, explanation,
                category, topic, primary_topic_key, primary_topic_name, difficulty,
                target_role, experience_level, evaluation_rubric,
                key_points_snapshot, sources_snapshot, $2, $2
             FROM question_revisions WHERE id = $3`,
            [proposalRevisionId, adminId, baseline.rows[0].id],
        );
        await expect(
            client.query(
                `INSERT INTO question_revisions (
                    question_id, content_version, rubric_version, kind,
                    revision_status, revision_number, base_content_version,
                    base_rubric_version, revision_version, external_key, content,
                    reference_answer, explanation, category, topic,
                    primary_topic_key, primary_topic_name, difficulty, target_role,
                    evaluation_rubric, key_points_snapshot, sources_snapshot,
                    created_by_user_id, updated_by_user_id
                 ) SELECT question_id, content_version, rubric_version, 'PROPOSAL',
                    'DRAFT', 2, content_version, rubric_version, 1, external_key,
                    content, reference_answer, explanation, category, topic,
                    primary_topic_key, primary_topic_name, difficulty, target_role,
                    evaluation_rubric, key_points_snapshot, sources_snapshot, $1, $1
                 FROM question_revisions WHERE id = $2`,
                [adminId, baseline.rows[0].id],
            ),
        ).rejects.toMatchObject({ code: '23505' });

        const proposal = await client.query(
            'SELECT kind, revision_status, revision_number, revision_version, approved_revision_version FROM question_revisions WHERE id = $1',
            [proposalRevisionId],
        );
        expect(proposal.rows[0]).toEqual({
            kind: 'PROPOSAL',
            revision_status: 'DRAFT',
            revision_number: 1,
            revision_version: 1,
            approved_revision_version: null,
        });
    });

    it('binds an attempt only explicitly and prevents deletion of referenced snapshots', async () => {
        const baseline = await client.query(
            `SELECT id FROM question_revisions WHERE question_id = $1 AND kind = 'PUBLISHED_BASELINE'`,
            [publishedQuestionId],
        );
        await client.query(
            'UPDATE practice_attempts SET question_revision_id = $2 WHERE id = $1',
            [attemptId, baseline.rows[0].id],
        );
        await expect(
            client.query('DELETE FROM question_revisions WHERE id = $1', [
                baseline.rows[0].id,
            ]),
        ).rejects.toMatchObject({ code: '55000' });
    });

    it('keeps preexisting PROMOTED snapshots immutable', async () => {
        await expect(
            client.query(
                'UPDATE question_revisions SET content = content || $2 WHERE id = $1',
                [promotedRevisionId, ' changed'],
            ),
        ).rejects.toMatchObject({ code: '55000' });
        await expect(
            client.query('DELETE FROM question_revisions WHERE id = $1', [
                promotedRevisionId,
            ]),
        ).rejects.toMatchObject({ code: '55000' });
    });

    it('keeps existing Question review events targeted at the logical Question', async () => {
        const events = await client.query(
            'SELECT target, revision_id FROM question_review_events WHERE question_id = $1 ORDER BY created_at',
            [publishedQuestionId],
        );
        expect(events.rows).toEqual([
            { target: 'QUESTION', revision_id: null },
            { target: 'QUESTION', revision_id: null },
        ]);
    });

    it('increments revisionVersion exactly once for real edits and never for no-ops or lifecycle-only work', async () => {
        const before = await revisionState(client, proposalRevisionId);
        await client.query(
            `UPDATE question_revisions
             SET content = content || ' edited', updated_by_user_id = $2
             WHERE id = $1`,
            [proposalRevisionId, adminId],
        );
        expect((await revisionState(client, proposalRevisionId)).revision_version).toBe(
            before.revision_version + 1,
        );
        await client.query(
            'UPDATE question_revisions SET content = content WHERE id = $1',
            [proposalRevisionId],
        );
        expect((await revisionState(client, proposalRevisionId)).revision_version).toBe(
            before.revision_version + 1,
        );
        await expect(
            client.query(
                'UPDATE question_revisions SET revision_version = revision_version + 2 WHERE id = $1',
                [proposalRevisionId],
            ),
        ).rejects.toMatchObject({ code: '23514' });
        await expect(
            client.query(
                `UPDATE question_revisions SET kind = 'PUBLISHED_BASELINE' WHERE id = $1`,
                [proposalRevisionId],
            ),
        ).rejects.toMatchObject({ code: '55000' });
        await expect(
            client.query(
                'UPDATE question_revisions SET base_content_version = base_content_version + 1 WHERE id = $1',
                [proposalRevisionId],
            ),
        ).rejects.toMatchObject({ code: '55000' });
    });

    it('enforces least privilege and event/transition atomicity', async () => {
        await expect(
            reviewer.query(
                `UPDATE question_revisions SET content = content || ' forbidden' WHERE id = $1`,
                [proposalRevisionId],
            ),
        ).rejects.toMatchObject({ code: '42501' });
        await expect(
            runtime.query(
                `UPDATE question_revisions SET revision_status = 'IN_REVIEW' WHERE id = $1`,
                [proposalRevisionId],
            ),
        ).rejects.toMatchObject({ code: '42501' });
        await expect(
            reviewer.query(
                `UPDATE question_revisions SET revision_status = 'IN_REVIEW', updated_by_user_id = $2 WHERE id = $1`,
                [proposalRevisionId, adminId],
            ),
        ).rejects.toMatchObject({ code: '23514' });

        await reviewer.query('BEGIN');
        await insertRevisionEvent(
            reviewer,
            proposalRevisionId,
            'START_REVIEW',
            'DRAFT',
            'IN_REVIEW',
        );
        await expect(reviewer.query('COMMIT')).rejects.toMatchObject({
            code: '23514',
        });
        await reviewer.query('ROLLBACK');
        expect((await revisionState(client, proposalRevisionId)).revision_status).toBe(
            'DRAFT',
        );

        await applyRevisionTransition(
            reviewer,
            proposalRevisionId,
            'START_REVIEW',
            'DRAFT',
            'IN_REVIEW',
        );
        expect((await revisionState(client, proposalRevisionId)).revision_status).toBe(
            'IN_REVIEW',
        );
    });

    it('validates revision actors, reasons and target ownership', async () => {
        const state = await revisionState(client, proposalRevisionId);
        await expect(
            reviewer.query(
                `INSERT INTO question_review_events (
                    question_id, actor_user_id, target, revision_id,
                    revision_action, previous_status, new_status,
                    content_version, rubric_version, revision_version, reason
                 ) VALUES ($1, '10000000-0000-4000-8000-000000000001',
                    'REVISION', $2, 'REQUEST_CHANGES', 'IN_REVIEW',
                    'CHANGES_REQUESTED', $3, $4, $5, 'reason')`,
                [
                    publishedQuestionId,
                    proposalRevisionId,
                    state.content_version,
                    state.rubric_version,
                    state.revision_version,
                ],
            ),
        ).rejects.toMatchObject({ code: '42501' });
        await expect(
            insertRevisionEvent(
                reviewer,
                proposalRevisionId,
                'REQUEST_CHANGES',
                'IN_REVIEW',
                'CHANGES_REQUESTED',
            ),
        ).rejects.toMatchObject({ code: '23514' });
        await expect(
            reviewer.query(
                `INSERT INTO question_review_events (
                    question_id, actor_user_id, target, revision_id,
                    revision_action, previous_status, new_status,
                    content_version, rubric_version, revision_version, reason
                 ) VALUES ('20000000-0000-4000-8000-000000000002', $1,
                    'REVISION', $2, 'REQUEST_CHANGES', 'IN_REVIEW',
                    'CHANGES_REQUESTED', $3, $4, $5, 'reason')`,
                [
                    adminId,
                    proposalRevisionId,
                    state.content_version,
                    state.rubric_version,
                    state.revision_version,
                ],
            ),
        ).rejects.toMatchObject({ code: expect.stringMatching(/23503|23514/) });
    });

    it('serializes concurrent terminal review decisions and rejects stale evidence', async () => {
        const secondReviewer = new pg.Client({
            connectionString: urlForRole(databaseUrl, 'interviewly_reviewer'),
        });
        await secondReviewer.connect();
        await reviewer.query('BEGIN');
        await insertRevisionEvent(
            reviewer,
            proposalRevisionId,
            'REJECT',
            'IN_REVIEW',
            'REJECTED',
            'Technical reasoning is incomplete.',
        );
        const competing = insertRevisionEvent(
            secondReviewer,
            proposalRevisionId,
            'REQUEST_CHANGES',
            'IN_REVIEW',
            'CHANGES_REQUESTED',
            'Please clarify the explanation.',
        );
        await reviewer.query(
            `UPDATE question_revisions
             SET revision_status = 'REJECTED', reviewed_at = CURRENT_TIMESTAMP,
                 updated_by_user_id = $2
             WHERE id = $1`,
            [proposalRevisionId, adminId],
        );
        await reviewer.query('COMMIT');
        await expect(competing).rejects.toMatchObject({ code: '40001' });
        await secondReviewer.end();
        await expect(
            client.query(
                `UPDATE question_revisions SET content = content || ' forbidden', updated_by_user_id = $2 WHERE id = $1`,
                [proposalRevisionId, adminId],
            ),
        ).rejects.toMatchObject({ code: '55000' });
    });

    it('binds approval to the exact revisionVersion and blocks direct promotion', async () => {
        await createProposalFromBaseline(client, approvedRevisionId, 3);
        await applyRevisionTransition(
            reviewer,
            approvedRevisionId,
            'START_REVIEW',
            'DRAFT',
            'IN_REVIEW',
        );
        await applyRevisionTransition(
            reviewer,
            approvedRevisionId,
            'REQUEST_CHANGES',
            'IN_REVIEW',
            'CHANGES_REQUESTED',
            'Clarify the transaction boundary.',
        );
        const beforeEdit = await revisionState(client, approvedRevisionId);
        await client.query(
            `UPDATE question_revisions
             SET explanation = explanation || ' clarified', updated_by_user_id = $2
             WHERE id = $1`,
            [approvedRevisionId, adminId],
        );
        expect(
            (await revisionState(client, approvedRevisionId)).revision_version,
        ).toBe(beforeEdit.revision_version + 1);
        await applyRevisionTransition(
            reviewer,
            approvedRevisionId,
            'RESUBMIT',
            'CHANGES_REQUESTED',
            'IN_REVIEW',
        );
        await expect(
            reviewer.query(
                `UPDATE question_revisions
                 SET revision_status = 'APPROVED', approved_revision_version = revision_version,
                     reviewed_at = CURRENT_TIMESTAMP, updated_by_user_id = $2
                 WHERE id = $1`,
                [approvedRevisionId, adminId],
            ),
        ).rejects.toMatchObject({ code: '23514' });
        await applyRevisionTransition(
            reviewer,
            approvedRevisionId,
            'APPROVE',
            'IN_REVIEW',
            'APPROVED',
        );
        const approved = await revisionState(client, approvedRevisionId);
        expect(approved.approved_revision_version).toBe(
            approved.revision_version,
        );
        await expect(
            client.query(
                `UPDATE question_revisions SET content = content || ' forbidden', updated_by_user_id = $2 WHERE id = $1`,
                [approvedRevisionId, adminId],
            ),
        ).rejects.toMatchObject({ code: '55000' });
        await expect(
            reviewer.query(
                `UPDATE question_revisions
                 SET approved_revision_version = approved_revision_version + 1
                 WHERE id = $1`,
                [approvedRevisionId],
            ),
        ).rejects.toMatchObject({ code: '55000' });
        await expect(
            reviewer.query(
                `UPDATE question_revisions
                 SET revision_status = 'PROMOTED', updated_by_user_id = $2
                 WHERE id = $1`,
                [approvedRevisionId, adminId],
            ),
        ).rejects.toMatchObject({ code: '55000' });
        await expect(
            reviewer.query(
                'UPDATE question_review_events SET reason = reason WHERE revision_id = $1',
                [approvedRevisionId],
            ),
        ).rejects.toMatchObject({ code: '42501' });
        await expect(
            reviewer.query(
                'DELETE FROM question_review_events WHERE revision_id = $1',
                [approvedRevisionId],
            ),
        ).rejects.toMatchObject({ code: '42501' });
    });
});

async function insertPreMigrationFixtures(client: pg.Client) {
    await client.query(
        `INSERT INTO users (id, email, password_hash, full_name, role)
         VALUES ($1, 'revision-admin@example.test', 'test', 'Revision Admin', 'ADMIN')`,
        [adminId],
    );
    await client.query(`
        INSERT INTO questions (external_key, content, category, topic, difficulty, target_role)
        SELECT 'revision-draft.' || lpad(value::text, 3, '0'), 'Draft ' || value,
               'TECHNICAL', 'Draft', 'EASY', 'Software Engineer'
        FROM generate_series(1, 80) value
    `);
    const topic = await client.query<{ id: string }>(`
        INSERT INTO question_topics (key, name)
        VALUES ('database.transactions', 'Database Transactions') RETURNING id
    `);
    await client.query(
        `INSERT INTO questions (
            id, external_key, content, reference_answer, explanation, category,
            topic, primary_topic_id, difficulty, target_role, review_status,
            publication_status, evaluation_rubric
         ) VALUES ($1, 'revision.published.001',
            'How does a transaction preserve consistency?',
            'It commits atomically or rolls back.',
            'Atomicity prevents partial persistence.', 'TECHNICAL',
            'Transactions', $2, 'MEDIUM', 'Backend Developer', 'DRAFT', 'DRAFT', $3::jsonb)`,
        [publishedQuestionId, topic.rows[0].id, JSON.stringify(rubric())],
    );
    await client.query(
        `INSERT INTO question_key_points (question_id, key, description, sort_order)
         VALUES ($1, 'atomicity', 'Explains atomic commit and rollback', 0)`,
        [publishedQuestionId],
    );
    await client.query(
        `INSERT INTO question_sources (question_id, url, title, publisher, source_type, accessed_at)
         VALUES ($1, 'https://www.postgresql.org/docs/current/tutorial-transactions.html',
                 'Transactions', 'PostgreSQL', 'OFFICIAL_DOCUMENTATION', CURRENT_TIMESTAMP)`,
        [publishedQuestionId],
    );
    const versions = await client.query<{
        content_version: number;
        rubric_version: number;
    }>('SELECT content_version, rubric_version FROM questions WHERE id = $1', [
        publishedQuestionId,
    ]);
    const values = versions.rows[0];
    await applyReviewTransition(client, 'START_REVIEW', 'DRAFT', 'IN_REVIEW', values);
    await applyReviewTransition(client, 'APPROVE', 'IN_REVIEW', 'APPROVED', values);
    await client.query(
        `UPDATE questions SET publication_status = 'PUBLISHED' WHERE id = $1`,
        [publishedQuestionId],
    );
    await client.query(
        `INSERT INTO question_bookmarks (id, user_id, question_id)
         VALUES ($1, '10000000-0000-4000-8000-000000000001', $2)`,
        [bookmarkId, publishedQuestionId],
    );
    await client.query(
        `INSERT INTO practice_attempts (
            id, user_id, question_id, question_content_version, question_rubric_version
         ) VALUES ($1, '10000000-0000-4000-8000-000000000001', $2, $3, $4)`,
        [
            attemptId,
            publishedQuestionId,
            values.content_version,
            values.rubric_version,
        ],
    );
}

async function insertPromotedFixture(client: pg.Client) {
    await client.query(
        `INSERT INTO question_revisions (
            id, question_id, content_version, rubric_version, kind,
            revision_status, revision_number, base_content_version,
            base_rubric_version, revision_version, approved_revision_version,
            external_key, content, context, reference_answer, explanation,
            category, topic, primary_topic_key, primary_topic_name, difficulty,
            target_role, experience_level, evaluation_rubric,
            key_points_snapshot, sources_snapshot, created_by_user_id,
            updated_by_user_id, promoted_at
         ) SELECT $1, question_id, content_version + 1, rubric_version, 'PROPOSAL',
            'PROMOTED', 2, content_version, rubric_version, 1, 1,
            external_key, content || ' promoted', context, reference_answer,
            explanation, category, topic, primary_topic_key,
            primary_topic_name, difficulty, target_role, experience_level,
            evaluation_rubric, key_points_snapshot, sources_snapshot, $2, $2,
            CURRENT_TIMESTAMP
         FROM question_revisions
         WHERE question_id = $3 AND kind = 'PUBLISHED_BASELINE'`,
        [promotedRevisionId, adminId, publishedQuestionId],
    );
}

async function applyReviewTransition(
    client: pg.Client,
    action: 'START_REVIEW' | 'APPROVE',
    previous: 'DRAFT' | 'IN_REVIEW',
    next: 'IN_REVIEW' | 'APPROVED',
    versions: { content_version: number; rubric_version: number },
) {
    await client.query('BEGIN');
    try {
        await client.query(
            `INSERT INTO question_review_events (
                question_id, actor_user_id, action, previous_status, new_status,
                content_version, rubric_version
             ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [
                publishedQuestionId,
                adminId,
                action,
                previous,
                next,
                versions.content_version,
                versions.rubric_version,
            ],
        );
        await client.query(
            `UPDATE questions SET review_status = $2::question_review_status_enum,
                reviewed_at = CASE WHEN $2::text = 'APPROVED' THEN CURRENT_TIMESTAMP ELSE reviewed_at END,
                approved_content_version = CASE WHEN $2::text = 'APPROVED' THEN content_version ELSE NULL END,
                approved_rubric_version = CASE WHEN $2::text = 'APPROVED' THEN rubric_version ELSE NULL END
             WHERE id = $1`,
            [publishedQuestionId, next],
        );
        await client.query('COMMIT');
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    }
}

function rubric() {
    return {
        schemaVersion: 1,
        rubricVersion: 1,
        evaluationMode: 'SEMANTIC_EVIDENCE',
        instructions: 'Evaluate transaction reasoning.',
        criteria: [
            {
                key: 'atomicity',
                description: 'Explains atomicity.',
                weight: 100,
                expectedEvidence: ['Commit or rollback as one unit.'],
                missingEvidenceGuidance: 'Does not explain atomicity.',
                incorrectEvidenceGuidance: 'Claims partial commit is safe.',
                misconceptionIndicators: [],
                acceptableAlternatives: ['All-or-nothing transaction.'],
            },
        ],
    };
}

async function createProposalFromBaseline(
    client: pg.Client,
    revisionId: string,
    revisionNumber: number,
) {
    await client.query(
        `INSERT INTO question_revisions (
            id, question_id, content_version, rubric_version, kind,
            revision_status, revision_number, base_content_version,
            base_rubric_version, revision_version, external_key, content,
            context, reference_answer, explanation, category, topic,
            primary_topic_key, primary_topic_name, difficulty, target_role,
            experience_level, evaluation_rubric, key_points_snapshot,
            sources_snapshot, created_by_user_id, updated_by_user_id
         ) SELECT $1, question_id, content_version, rubric_version, 'PROPOSAL',
            'DRAFT', $2, content_version, rubric_version, 1, external_key,
            content || ' new proposal', context, reference_answer, explanation,
            category, topic, primary_topic_key, primary_topic_name, difficulty,
            target_role, experience_level, evaluation_rubric,
            key_points_snapshot, sources_snapshot, $3, $3
         FROM question_revisions
         WHERE question_id = $4 AND kind = 'PUBLISHED_BASELINE'`,
        [revisionId, revisionNumber, adminId, publishedQuestionId],
    );
}

async function insertRevisionEvent(
    connection: pg.Client,
    revisionId: string,
    action:
        | 'START_REVIEW'
        | 'APPROVE'
        | 'REQUEST_CHANGES'
        | 'REJECT'
        | 'RESUBMIT',
    previous: 'DRAFT' | 'IN_REVIEW' | 'CHANGES_REQUESTED',
    next: 'IN_REVIEW' | 'APPROVED' | 'CHANGES_REQUESTED' | 'REJECTED',
    reason?: string,
) {
    const state = await revisionState(connection, revisionId);
    return connection.query(
        `INSERT INTO question_review_events (
            question_id, actor_user_id, target, revision_id, revision_action,
            previous_status, new_status, content_version, rubric_version,
            revision_version, reason
         ) VALUES ($1, $2, 'REVISION', $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
            publishedQuestionId,
            adminId,
            revisionId,
            action,
            previous,
            next,
            state.content_version,
            state.rubric_version,
            state.revision_version,
            reason ?? null,
        ],
    );
}

async function applyRevisionTransition(
    connection: pg.Client,
    revisionId: string,
    action:
        | 'START_REVIEW'
        | 'APPROVE'
        | 'REQUEST_CHANGES'
        | 'REJECT'
        | 'RESUBMIT',
    previous: 'DRAFT' | 'IN_REVIEW' | 'CHANGES_REQUESTED',
    next: 'IN_REVIEW' | 'APPROVED' | 'CHANGES_REQUESTED' | 'REJECTED',
    reason?: string,
) {
    await connection.query('BEGIN');
    try {
        await insertRevisionEvent(
            connection,
            revisionId,
            action,
            previous,
            next,
            reason,
        );
        await connection.query(
            `UPDATE question_revisions
             SET revision_status = $2::question_revision_status_enum,
                 approved_revision_version = CASE WHEN $2::text = 'APPROVED' THEN revision_version ELSE NULL END,
                 reviewed_at = CASE WHEN $2::text IN ('APPROVED', 'CHANGES_REQUESTED', 'REJECTED') THEN CURRENT_TIMESTAMP ELSE reviewed_at END,
                 updated_by_user_id = $3
             WHERE id = $1`,
            [revisionId, next, adminId],
        );
        await connection.query('COMMIT');
    } catch (error) {
        await connection.query('ROLLBACK');
        throw error;
    }
}

async function revisionState(connection: pg.Client, revisionId: string) {
    const result = await connection.query<{
        content_version: number;
        rubric_version: number;
        revision_version: number;
        revision_status: string;
        approved_revision_version: number | null;
    }>(
        `SELECT content_version, rubric_version, revision_version,
                revision_status, approved_revision_version
         FROM question_revisions WHERE id = $1`,
        [revisionId],
    );
    return result.rows[0];
}

function urlForRole(databaseUrl: string, role: string) {
    const url = new URL(databaseUrl);
    url.searchParams.set('options', `-c role=${role}`);
    return url.toString();
}
