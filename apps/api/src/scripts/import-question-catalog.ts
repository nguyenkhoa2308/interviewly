import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { QuestionCatalogImportService } from '../modules/question-bank/question-catalog-import.service';

async function main() {
    const args = process.argv.slice(2);
    const apply = args.includes('--apply');
    const json = args.includes('--json');
    const databaseIndex = args.indexOf('--database-url');
    if (apply && databaseIndex < 0)
        throw new Error(
            'Apply requires an explicit --database-url. The default database is never used for writes.',
        );
    if (databaseIndex >= 0) process.env.DATABASE_URL = args[databaseIndex + 1];
    const files = args.filter(
        (arg, index) =>
            !arg.startsWith('--') &&
            (databaseIndex < 0 || index !== databaseIndex + 1),
    );
    if (!files.length)
        throw new Error('Provide at least one catalog JSON file.');
    const batches = await Promise.all(
        files.map(async (file) =>
            JSON.parse(await readFile(resolve(file), 'utf8')),
        ),
    );
    const input = {
        schemaVersion: 1,
        topics: batches.flatMap((batch) => batch.topics ?? []),
        questions: batches.flatMap((batch) => batch.questions ?? []),
    };
    // ConfigModule.forRoot() evaluates while its module is imported. Import it
    // only after the explicit CLI database URL has replaced the environment so
    // --database-url can never fall back to the API runtime target.
    const { QuestionCatalogImportCliModule } = await import(
        './question-catalog-import-cli.module.js'
    );
    const app = await NestFactory.createApplicationContext(
        QuestionCatalogImportCliModule,
        {
            logger: false,
        },
    );
    try {
        const report = await app
            .get(QuestionCatalogImportService)
            .run(input, apply);
        const target = safeDatabaseTarget(process.env.DATABASE_URL);
        process.stdout.write(
            `${json ? JSON.stringify({ target, ...report }) : render(report, target)}\n`,
        );
        process.exitCode = report.eligible ? 0 : 2;
    } finally {
        await app.close();
    }
}

function render(
    report: Awaited<ReturnType<QuestionCatalogImportService['run']>>,
    target: string,
) {
    return [
        `Question catalog ${report.mode}`,
        `Database: ${target}`,
        `Eligible: ${report.eligible ? 'yes' : 'no'}`,
        `Total: ${report.total}; valid: ${report.valid}`,
        `${report.mode === 'dry-run' ? 'Predicted creates' : 'Created'}: ${report.created}`,
        `${report.mode === 'dry-run' ? 'Predicted updates' : 'Updated'}: ${report.updated}`,
        `Unchanged: ${report.unchanged}; rejected: ${report.rejected}; conflicts: ${report.conflicts}`,
        `Suspected duplicates: ${report.suspectedDuplicates.length}`,
        ...report.items
            .filter((item) => item.code)
            .map(
                (item) =>
                    `${item.externalKey}: ${item.code} ${item.message ?? ''}`,
            ),
    ].join('\n');
}

function safeDatabaseTarget(value: string | undefined) {
    if (!value) return 'unconfigured';
    const url = new URL(value);
    return `${url.hostname}:${url.port || '5432'}${url.pathname}`;
}

main().catch((error: unknown) => {
    process.stderr.write(
        `${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exitCode = 1;
});
