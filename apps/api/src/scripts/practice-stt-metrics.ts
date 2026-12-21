import type { Sample } from './practice-stt-poc';

const uncertaintyPattern = /\[không rõ\]/giu;
const benchmarkTerms = [
    'Angular',
    'Signal',
    'Computed Signal',
    'effect',
    'RxJS',
    'Dependency Injection',
    'React',
    'useEffect',
];

function words(text: string): string[] {
    return (
        text
            .normalize('NFC')
            .toLowerCase()
            .match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
    );
}

function editDistance(reference: string[], actual: string[]): number {
    let row = Array.from({ length: actual.length + 1 }, (_, index) => index);
    for (const [index, expected] of reference.entries()) {
        const next = [index + 1];
        for (const [column, word] of actual.entries()) {
            next.push(
                Math.min(
                    row[column + 1] + 1,
                    next[column] + 1,
                    row[column] + Number(expected !== word),
                ),
            );
        }
        row = next;
    }
    return row[actual.length];
}

function countTerms(tokens: string[], phrases: string[][]): number[] {
    const counts = phrases.map(() => 0);
    for (let index = 0; index < tokens.length;) {
        const match = phrases.findIndex((phrase) =>
            phrase.every((word, offset) => word === tokens[index + offset]),
        );
        if (match !== -1) counts[match] += 1;
        index += match === -1 ? 1 : phrases[match].length;
    }
    return counts;
}

export function compareTranscript(transcript: string | null, sample: Sample) {
    if (transcript === null) return null;
    const uncertaintyMarkers = [...transcript.matchAll(uncertaintyPattern)]
        .length;
    const reference = sample.humanTranscript
        ? words(sample.humanTranscript)
        : [];
    if (!reference.length)
        return {
            uncertaintyMarkers,
            accuracy: 'NOT VERIFIED — human transcript unavailable',
        };

    const actual = words(transcript.replace(uncertaintyPattern, ' '));
    const distinct = new Map<string, { term: string; tokens: string[] }>();
    for (const term of [...benchmarkTerms, ...sample.context.vocabulary]) {
        const tokens = words(term);
        const key = tokens.join(' ');
        if (key && !distinct.has(key)) distinct.set(key, { term, tokens });
    }
    const terms = [...distinct.values()].sort(
        (a, b) => b.tokens.length - a.tokens.length,
    );
    const phrases = terms.map(({ tokens }) => tokens);
    const expectedCounts = countTerms(reference, phrases);
    const actualCounts = countTerms(
        transcript
            .split(uncertaintyPattern)
            .flatMap((part) => [...words(part), '']),
        phrases,
    );
    const termCounts = terms.map(({ term }, index) => ({
        term,
        expected: expectedCounts[index],
        heard: actualCounts[index],
        matched: Math.min(expectedCounts[index], actualCounts[index]),
        extra: Math.max(0, actualCounts[index] - expectedCounts[index]),
    }));
    const expected = expectedCounts.reduce((total, count) => total + count, 0);
    const matched = termCounts.reduce((total, term) => total + term.matched, 0);
    const edits = editDistance(reference, actual);
    return {
        uncertaintyMarkers,
        wordErrorRate: edits / reference.length,
        edits,
        referenceWords: reference.length,
        terminologyRecall: expected ? matched / expected : null,
        termCounts: termCounts.filter((term) => term.expected || term.heard),
        semanticReview:
            'NOT VERIFIED — compare against audio for inventions, changed facts, negations and numbers',
    };
}
