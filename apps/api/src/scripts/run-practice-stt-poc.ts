import 'reflect-metadata';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { GoogleGenAI } from '@google/genai';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AiModule } from '../modules/ai/ai.module';
import { GEMINI_CLIENT } from '../modules/ai/ai.tokens';
import {
    compareTranscript,
    maxWavBytes,
    model,
    sampleSchema,
    transcribe,
    wavDuration,
} from './practice-stt-poc';

const usage =
    'Usage: node dist/scripts/run-practice-stt-poc.js [--run] [--context-first] sample.json';

async function readInput(path: string, maxBytes: number, label: string) {
    const file = await stat(path).catch(() => null);
    if (!file?.isFile() || file.size > maxBytes) {
        throw new InputError(
            `${label} is missing, not a file, or exceeds its size limit.`,
        );
    }
    return readFile(path).catch(() => {
        throw new InputError(`${label} could not be read.`);
    });
}

class InputError extends Error {}

async function main() {
    const { values, positionals } = parseArgs({
        options: {
            run: { type: 'boolean' },
            'context-first': { type: 'boolean' },
            help: { type: 'boolean' },
        },
        allowPositionals: true,
    });
    if (values.help) {
        console.log(usage);
        return;
    }
    if (process.env.NODE_ENV !== 'development') {
        throw new InputError('This PoC requires NODE_ENV=development.');
    }
    if (positionals.length !== 1) throw new InputError(usage);
    const samplePath = resolve(positionals[0]);
    const manifest = await readInput(samplePath, 100_000, 'Sample manifest');
    let input: unknown;
    try {
        input = JSON.parse(manifest.toString('utf8').replace(/^\uFEFF/, ''));
    } catch {
        throw new InputError('Sample manifest must be valid JSON.');
    }
    const parsed = sampleSchema.safeParse(input);
    if (!parsed.success) {
        const fields = parsed.error.issues.map(
            (issue) => `${issue.path.join('.') || 'manifest'} (${issue.code})`,
        );
        throw new InputError(`Invalid sample fields: ${fields.join(', ')}`);
    }
    const sample = parsed.data;
    const audioPath = resolve(dirname(samplePath), sample.audioFile);
    const buffer = await readInput(audioPath, maxWavBytes, 'Audio');
    let seconds: number;
    try {
        seconds = wavDuration(buffer);
    } catch (error) {
        throw new InputError(
            error instanceof Error ? error.message : 'WAV validation failed.',
        );
    }
    const webSpeech = sample.webSpeechTranscript ?? null;
    const audioSha256 = createHash('sha256').update(buffer).digest('hex');
    const contextSha256 = createHash('sha256')
        .update(JSON.stringify(sample.context))
        .digest('hex');
    const report = {
        model,
        audio: {
            seconds,
            bytes: buffer.length,
            mimeType: sample.mimeType,
            sha256: audioSha256,
        },
        contextSha256,
        webSpeech: {
            transcript: webSpeech,
            stopToFinalMs: sample.webSpeechFinalizationMs ?? null,
            metrics: compareTranscript(webSpeech, sample),
        },
    };
    if (!values.run) {
        console.log(JSON.stringify({ ...report, gemini: 'NOT RUN' }, null, 2));
        return;
    }
    if (!process.env.GEMINI_API_KEY?.trim()) {
        throw new InputError(
            'GEMINI_API_KEY is unavailable. Load the existing local API environment.',
        );
    }
    const config = await ConfigModule.forRoot({
        ignoreEnvFile: true,
        isGlobal: true,
        load: [
            () => ({
                GEMINI_MODEL: model,
                GEMINI_FALLBACK_MODELS: '',
                AI_REQUEST_TIMEOUT_MS: 90_000,
            }),
        ],
    });
    const app = await NestFactory.createApplicationContext(
        { module: PracticeSttPocModule, imports: [config, AiModule] },
        { logger: false, abortOnError: false },
    );
    try {
        // Reuse the SDK client from AiModule, while bypassing the text-only provider's model fallback.
        const client = app.get<GoogleGenAI>(GEMINI_CLIENT, { strict: false });
        const generate = client.models.generateContent.bind(client.models);
        const base64 = buffer.toString('base64');
        const order = values['context-first']
            ? (['context', 'baseline'] as const)
            : (['baseline', 'context'] as const);
        const results = [];
        for (const lane of order) {
            const result = await transcribe(
                generate,
                base64,
                lane === 'context' ? sample.context : undefined,
            );
            results.push({
                lane,
                ...result,
                metrics: compareTranscript(result.transcript, sample),
            });
            // A provider failure makes this pair incomplete. Avoid another request in that case.
            if (result.error) {
                process.exitCode = 1;
                break;
            }
        }
        console.log(
            JSON.stringify(
                {
                    ...report,
                    gemini: results,
                    comparisonComplete:
                        results.length === 2 && !process.exitCode,
                },
                null,
                2,
            ),
        );
    } finally {
        await app.close();
    }
}

class PracticeSttPocModule {}

void main().catch((error: unknown) => {
    console.error(
        error instanceof InputError ? error.message : `PoC failed. ${usage}`,
    );
    process.exitCode = 1;
});
