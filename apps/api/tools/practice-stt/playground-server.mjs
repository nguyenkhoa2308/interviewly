import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, mkdtemp, unlink, rmdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import { tmpdir } from 'node:os';

const { values } = parseArgs({
    options: {
        port: { type: 'string' },
        'gemini-free-tier': { type: 'boolean' },
    },
});
if (process.env.NODE_ENV !== 'development')
    throw new Error('Set NODE_ENV=development to start the STT playground.');
const port = Number(values.port ?? 4317);
if (!Number.isInteger(port) || port < 1024 || port > 65535)
    throw new Error('Invalid loopback port.');
const host = `127.0.0.1:${port}`;
const origin = `http://${host}`;
const geminiKey = values['gemini-free-tier']
    ? process.env.GEMINI_API_KEY?.trim()
    : null;
if (values['gemini-free-tier'] && !geminiKey)
    throw new Error('The free-tier Gemini API key is missing.');

const require = createRequire(import.meta.url);
const ts = require('typescript');
const {
    sampleSchema,
    wavDuration,
} = require('../../dist/scripts/practice-stt-poc.js');
const root = fileURLToPath(new URL('../../../../', import.meta.url));
const cli = join(root, 'apps/api/dist/scripts/run-practice-stt-poc.js');
const run = promisify(execFile);
const maxBody = 2_800_000;
const audioSource = join(root, 'apps/web/src/lib/microphone-audio.ts');
const microphoneJs = ts.transpileModule(await readFile(audioSource, 'utf8'), {
    compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ES2022,
    },
}).outputText;

const metricsJs = ts.transpileModule(
    await readFile(
        join(root, 'apps/api/src/scripts/practice-stt-metrics.ts'),
        'utf8',
    ),
    {
        compilerOptions: {
            target: ts.ScriptTarget.ES2022,
            module: ts.ModuleKind.ES2022,
        },
    },
).outputText;
const assets = new Map([
    [
        '/benchmark-wav.js',
        [new URL('benchmark-wav.js', import.meta.url), 'text/javascript'],
    ],
    ['/', [new URL('playground.html', import.meta.url), 'text/html']],
    [
        '/playground.css',
        [new URL('playground.css', import.meta.url), 'text/css'],
    ],
    [
        '/playground.js',
        [new URL('playground.js', import.meta.url), 'text/javascript'],
    ],
    ...['rnnoise-processor.js', 'rnnoise-jitsi-0.2.1.js'].map((name) => [
        `/audio/${name}`,
        [join(root, 'apps/web/public/audio', name), 'text/javascript'],
    ]),
]);

function send(response, status, body, type = 'application/json') {
    response.writeHead(status, { 'Content-Type': `${type}; charset=utf-8` });
    response.end(body);
}

function json(response, status, value) {
    send(response, status, JSON.stringify(value));
}

async function receive(request) {
    if (
        Number(request.headers['content-length']) > maxBody ||
        !request.headers['content-type']?.startsWith('application/json')
    )
        return null;
    const chunks = [];
    let bytes = 0;
    for await (const chunk of request) {
        bytes += chunk.length;
        if (bytes > maxBody) return null;
        chunks.push(chunk);
    }
    try {
        return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
        return null;
    }
}

let busy = false;
const server = createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; media-src 'self' blob:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    );
    if (request.headers.host !== host)
        return json(response, 403, {
            error: 'Use the advertised loopback URL.',
        });
    if (request.method === 'GET') {
        if (request.url === '/practice-stt-metrics.js')
            return send(response, 200, metricsJs, 'text/javascript');
        if (request.url === '/microphone-audio.js')
            return send(response, 200, microphoneJs, 'text/javascript');
        if (request.url === '/config' || request.url === '/config.json')
            return json(response, 200, {
                gemini: Boolean(geminiKey),
            });
        const asset = assets.get(request.url);
        if (!asset) return json(response, 404, { error: 'Not found' });
        try {
            return send(response, 200, await readFile(asset[0]), asset[1]);
        } catch {
            return json(response, 404, { error: 'Asset unavailable' });
        }
    }
    if (request.method !== 'POST' || request.url !== '/benchmark')
        return json(response, 404, { error: 'Not found' });
    if (request.headers.origin !== origin)
        return json(response, 403, { error: 'Origin refused' });
    if (busy)
        return json(response, 409, {
            error: 'A benchmark is already running.',
        });
    busy = true;
    let folder;
    try {
        const body = await receive(request);
        const provider = body?.provider;
        if (provider === 'gemini' && !geminiKey)
            return json(response, 403, {
                error: 'Gemini is off. Use a verified free-tier project to enable it.',
            });
        if (
            provider !== 'gemini' ||
            !['rnnoise', 'native', 'standard', 'direct', 'file'].includes(
                body.captureMode,
            ) ||
            typeof body.audio !== 'string' ||
            body.audio.length > maxBody ||
            typeof body.audioSha256 !== 'string'
        ) {
            return json(response, 400, { error: 'Invalid benchmark request.' });
        }
        const sample = sampleSchema.safeParse({
            ...body.sample,
            audioFile: 'clip.wav',
            mimeType: 'audio/wav',
        });
        const audio = Buffer.from(body.audio, 'base64');
        let seconds;
        try {
            seconds = wavDuration(audio);
        } catch {
            seconds = 0;
        }
        if (
            !sample.success ||
            seconds <= 0 ||
            seconds > 65 ||
            createHash('sha256').update(audio).digest('hex') !==
                body.audioSha256
        ) {
            return json(response, 400, {
                error: 'Expected a matching WAV under 65 seconds and valid question context.',
            });
        }
        folder = await mkdtemp(join(tmpdir(), 'interviewly-stt-'));
        const manifest = join(folder, 'sample.json');
        await writeFile(join(folder, 'clip.wav'), audio);
        await writeFile(manifest, JSON.stringify(sample.data), 'utf8');
        const args = ['--run'];
        if (body.contextFirst === true) args.push('--context-first');
        const env = { ...process.env, NODE_ENV: 'development' };
        delete env.GOOGLE_API_KEY;
        delete env.GEMINI_API_KEY;
        if (provider === 'gemini') env.GEMINI_API_KEY = geminiKey;
        let stdout;
        try {
            ({ stdout } = await run(
                process.execPath,
                [cli, ...args, manifest],
                { cwd: root, env, timeout: 240_000, maxBuffer: 2_000_000 },
            ));
        } catch (error) {
            if (!error.stdout)
                return json(response, 502, {
                    error: `Gemini benchmark failed. Inspect the CLI directly.`,
                });
            stdout = error.stdout;
        }
        return json(response, 200, {
            ...JSON.parse(stdout),
            captureMode: body.captureMode,
        });
    } catch {
        return json(response, 500, {
            error: 'The local benchmark could not finish.',
        });
    } finally {
        if (folder) {
            await Promise.allSettled(
                ['clip.wav', 'sample.json'].map((name) =>
                    unlink(join(folder, name)),
                ),
            );
            await rmdir(folder).catch(() => {});
        }
        busy = false;
    }
});
server.requestTimeout = 30_000;
server.listen(port, '127.0.0.1', () =>
    console.log(`STT Benchmark Playground ${origin}`),
);
