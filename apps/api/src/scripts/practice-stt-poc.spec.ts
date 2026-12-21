import type { GenerateContentResponse, GoogleGenAI } from '@google/genai';
import { jest } from '@jest/globals';
import {
    compareTranscript,
    model,
    sampleSchema,
    transcribe,
    wavDuration,
} from './practice-stt-poc';

const sample = {
    audioFile: 'sample.wav',
    mimeType: 'audio/wav' as const,
    context: {
        question: 'Angular thay đổi trạng thái thế nào?',
        topic: 'Angular',
        vocabulary: ['React'],
    },
    webSpeechTranscript: 'Browser-only transcript',
    humanTranscript:
        'Angular không có Dependency Injection. Computed Signal và Signal.',
};

function oneSecondWav() {
    const wav = Buffer.alloc(32_044);
    wav.write('RIFF');
    wav.writeUInt32LE(wav.length - 8, 4);
    wav.write('WAVEfmt ', 8);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(16_000, 24);
    wav.writeUInt32LE(32_000, 28);
    wav.writeUInt16LE(2, 32);
    wav.writeUInt16LE(16, 34);
    wav.write('data', 36);
    wav.writeUInt32LE(32_000, 40);
    return wav;
}

it('accepts the exported WAV and rejects mislabeled or truncated data', () => {
    const wav = oneSecondWav();
    expect(wavDuration(wav)).toBe(1);
    expect(() => wavDuration(Buffer.alloc(100))).toThrow('PCM16 WAV');
    expect(() => wavDuration(wav.subarray(0, -2))).toThrow('PCM16 WAV');
    expect(
        sampleSchema.safeParse({ ...sample, mimeType: 'audio/webm' }).success,
    ).toBe(false);
});

it('rejects answer fields in the manifest and context', () => {
    expect(
        sampleSchema.safeParse({ ...sample, referenceAnswer: 'private' })
            .success,
    ).toBe(false);
    expect(
        sampleSchema.safeParse({
            ...sample,
            context: { ...sample.context, referenceAnswer: 'private' },
        }).success,
    ).toBe(false);
});

it('uses the same audio and configuration and sends only allowlisted context in the second lane', async () => {
    const generate = jest.fn<GoogleGenAI['models']['generateContent']>();
    generate.mockResolvedValue({
        text: JSON.stringify({
            transcript: 'Angular không có Dependency Injection. [không rõ]',
        }),
        candidates: [{ finishReason: 'STOP' }],
        usageMetadata: {
            promptTokenCount: 200,
            candidatesTokenCount: 40,
            thoughtsTokenCount: 10,
        },
    } as GenerateContentResponse);
    await transcribe(generate, 'same-audio');
    const result = await transcribe(generate, 'same-audio', sample.context);
    const [[baseline], [contextual]] = generate.mock.calls;
    const audio = { inlineData: { mimeType: 'audio/wav', data: 'same-audio' } };
    expect(baseline).toMatchObject({
        model,
        contents: [{ role: 'user', parts: [audio] }],
    });
    expect(contextual.contents).toEqual([
        {
            role: 'user',
            parts: [audio, { text: JSON.stringify(sample.context) }],
        },
    ]);
    expect(contextual.config).toEqual(baseline.config);
    expect(contextual.config?.systemInstruction).toContain(
        'Preserve negations',
    );
    expect(JSON.stringify(contextual)).not.toContain(sample.humanTranscript);
    expect(JSON.stringify(contextual)).not.toContain(
        sample.webSpeechTranscript,
    );
    expect(result).toMatchObject({
        transcript: 'Angular không có Dependency Injection. [không rõ]',
        error: null,
        paidEstimateUsd: 0.000185,
    });
});

it('reports a truncated response and omits raw provider errors', async () => {
    await expect(
        transcribe(
            async () =>
                ({
                    text: '{"transcript":"Angular"}',
                    candidates: [{ finishReason: 'MAX_TOKENS' }],
                }) as GenerateContentResponse,
            'sample',
        ),
    ).resolves.toMatchObject({
        transcript: null,
        error: 'Incomplete or empty transcription',
    });
    await expect(
        transcribe(async () => {
            throw new Error('raw provider error');
        }, 'sample'),
    ).resolves.toMatchObject({
        transcript: null,
        error: 'Gemini request failed',
    });
});

it('counts omitted negations and uncertainty and attributes nested terms to the longest match', () => {
    const metrics = compareTranscript(
        'Angular có Dependency Injection. Computed Signal [không rõ] React.',
        sample,
    );
    expect(metrics).toMatchObject({
        uncertaintyMarkers: 1,
        edits: 3,
        terminologyRecall: 0.75,
        termCounts: expect.arrayContaining([
            {
                term: 'Computed Signal',
                expected: 1,
                heard: 1,
                matched: 1,
                extra: 0,
            },
            { term: 'Signal', expected: 1, heard: 0, matched: 0, extra: 0 },
            { term: 'React', expected: 0, heard: 1, matched: 0, extra: 1 },
        ]),
    });
    expect(compareTranscript('', sample)).toMatchObject({ wordErrorRate: 1 });
    expect(compareTranscript(null, sample)).toBeNull();
});
