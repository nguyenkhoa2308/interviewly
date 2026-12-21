import { createHash } from 'node:crypto';

export type SkillKind = 'competency' | 'topic' | 'technology';
export type Evidence = {
    source: 'INTERVIEW' | 'PRACTICE';
    sourceId: string;
    occurredAt: Date;
    score: number;
    instrument: string;
    label: string;
    turnCount?: number;
    confidence: 'HIGH' | 'MEDIUM' | 'LOW';
};

export type Skill = {
    id: string;
    kind: SkillKind;
    label: string;
    evidence: Evidence[];
};
export const dayMs = 86_400_000;
const timezoneOffset = 7 * 3_600_000;
export const calendarDay = (date: Date) =>
    new Date(date.getTime() + timezoneOffset).toISOString().slice(0, 10);

export const normalizeLabel = (label: string) =>
    label
        .normalize('NFKC')
        .trim()
        .toLocaleLowerCase('vi-VN')
        .replace(/\s+/g, ' ');

export function periodBounds(days: number, now = new Date()) {
    const today = Date.parse(calendarDay(now)) - timezoneOffset;
    const currentStart = new Date(today - (days - 1) * dayMs);
    return {
        previousStart: new Date(currentStart.getTime() - days * dayMs),
        currentStart,
        through: now,
    };
}

export function addEvidence(
    skills: Map<string, Skill>,
    kind: SkillKind,
    label: string,
    evidence: Evidence,
) {
    const key = createHash('sha256')
        .update(normalizeLabel(label))
        .digest('hex')
        .slice(0, 24);
    const id = `${kind}-${key}`;
    let skill = skills.get(id);
    if (!skill) {
        skill = { id, kind, label, evidence: [] };
        skills.set(id, skill);
    }
    skill.evidence.push(evidence);
}

export function uniqueEvidence(rows: Evidence[]) {
    const results = new Map<string, Evidence>();
    const duplicates = new Set<string>();
    for (const row of rows) {
        const key = `${row.source}:${row.sourceId}`;
        if (results.has(key)) duplicates.add(key);
        else results.set(key, row);
    }
    // Ambiguous entries in one report cannot be treated as independent assessments.
    return [...results]
        .filter(([key]) => !duplicates.has(key))
        .map(([, row]) => row);
}

const round = (value: number) => Math.round(value * 100) / 100;

export function summarizeEvidence(rows: Evidence[]) {
    const count = rows.length;
    const average = count
        ? rows.reduce((sum, row) => sum + row.score, 0) / count
        : null;
    const score = count >= 2 && average !== null ? round(average) : null;
    return {
        score,
        count,
        confidence:
            score === null
                ? ('INSUFFICIENT' as const)
                : rows.every((row) => row.confidence === 'LOW')
                  ? ('LOW' as const)
                  : count >= 5 && rows.every((row) => row.confidence === 'HIGH')
                    ? ('HIGH' as const)
                    : ('MEDIUM' as const),
    };
}

function instrumentMix(rows: Evidence[]) {
    const counts = new Map<string, number>();
    for (const row of rows)
        counts.set(row.instrument, (counts.get(row.instrument) ?? 0) + 1);
    return counts;
}

export function summarizeSkill(skill: Skill, currentStart: Date) {
    const rows = uniqueEvidence(skill.evidence);
    const currentRows = rows.filter((row) => row.occurredAt >= currentStart);
    const previousRows = rows.filter((row) => row.occurredAt < currentStart);
    const current = summarizeEvidence(currentRows);
    const previous = summarizeEvidence(previousRows);
    const mix = instrumentMix(currentRows);
    const previousMix = instrumentMix(previousRows);
    const comparable =
        current.score !== null &&
        previous.score !== null &&
        mix.size === previousMix.size &&
        [...mix].every(
            ([key, count]) =>
                count * previous.count ===
                (previousMix.get(key) ?? 0) * current.count,
        );
    return {
        id: skill.id,
        kind: skill.kind,
        label: skill.label,
        current,
        previous,
        delta:
            comparable && current.score !== null && previous.score !== null
                ? round(current.score - previous.score)
                : null,
    };
}

export function evidenceTimeline(rows: Evidence[]) {
    const grouped = new Map<string, Evidence[]>();
    for (const row of rows) {
        const day = calendarDay(row.occurredAt);
        const bucket = grouped.get(day) ?? [];
        bucket.push(row);
        grouped.set(day, bucket);
    }
    return [...grouped]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([day, items]) => ({
            day,
            count: items.length,
            average: round(
                items.reduce((sum, item) => sum + item.score, 0) / items.length,
            ),
        }));
}
