import { randomBytes } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import pg from 'pg';

const FOUNDATION = '20261114090000_add_question_bank_practice_foundation';

export async function createQuestionIntegrityDatabase(
    adminUrl: string,
    options: {
        beforeMigration?: (
            migration: string,
            client: pg.Client,
        ) => Promise<void>;
    } = {},
) {
    const admin = new URL(adminUrl);
    if (!['localhost', '127.0.0.1'].includes(admin.hostname))
        throw new Error(
            'Integration database harness only permits local PostgreSQL',
        );
    const databaseName = `interviewly_question_integrity_${randomBytes(6).toString('hex')}`;
    const adminClient = new pg.Client({ connectionString: admin.toString() });
    await adminClient.connect();
    await adminClient.query(`CREATE DATABASE "${databaseName}"`);
    const database = new URL(admin.toString());
    database.pathname = `/${databaseName}`;
    const client = new pg.Client({ connectionString: database.toString() });
    await client.connect();
    try {
        const migrationsRoot = join(process.cwd(), 'prisma', 'migrations');
        const migrations = (
            await readdir(migrationsRoot, { withFileTypes: true })
        )
            .filter((entry) => entry.isDirectory())
            .map((entry) => entry.name)
            .sort();
        for (const migration of migrations) {
            await options.beforeMigration?.(migration, client);
            const sql = await readFile(
                join(migrationsRoot, migration, 'migration.sql'),
                'utf8',
            );
            await client.query(sql);
            if (migration === FOUNDATION) await insertLegacyFixtures(client);
        }
    } catch (error) {
        await client.end();
        await adminClient.query(`DROP DATABASE "${databaseName}" WITH (FORCE)`);
        await adminClient.end();
        throw error;
    }
    await client.end();
    return {
        databaseUrl: database.toString(),
        async dispose() {
            await adminClient.query(
                `DROP DATABASE "${databaseName}" WITH (FORCE)`,
            );
            const result = await adminClient.query<{ count: string }>(
                'SELECT count(*) FROM pg_database WHERE datname = $1',
                [databaseName],
            );
            await adminClient.end();
            if (result.rows[0].count !== '0')
                throw new Error('Disposable database was not removed');
        },
    };
}

async function insertLegacyFixtures(client: pg.Client) {
    await client.query(
        `INSERT INTO users (id, email, password_hash, full_name)
         VALUES ('10000000-0000-4000-8000-000000000001', 'legacy-fixture@example.test', 'test', 'Legacy Fixture')`,
    );
    await client.query(
        `INSERT INTO questions (id, content, category, topic, difficulty, target_role, publication_status)
         VALUES ('20000000-0000-4000-8000-000000000002', 'Legacy published content', 'TECHNICAL', 'Legacy', 'MEDIUM', 'Backend Developer', 'PUBLISHED')`,
    );
    await client.query(
        `INSERT INTO question_bookmarks (id, user_id, question_id)
         VALUES ('30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002')`,
    );
    await client.query(
        `INSERT INTO practice_attempts (id, user_id, question_id)
         VALUES ('40000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002')`,
    );
}
