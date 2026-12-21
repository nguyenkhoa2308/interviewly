import {
    addEvidence,
    evidenceTimeline,
    periodBounds,
    summarizeEvidence,
    summarizeSkill,
    type Evidence,
    type Skill,
} from './skill-progress.analysis';
import {
    competencyEvidenceSchema,
    skillDetailQuery,
    skillPeriodQuery,
} from './skill-progress.contract';

const row = (
    id: string,
    score: number,
    day: number,
    instrument = 'PRACTICE:v1',
): Evidence => ({
    sourceId: id,
    source: 'PRACTICE',
    score,
    occurredAt: new Date(Date.UTC(2026, 11, day, 6)),
    label: 'Question',
    instrument,
    confidence: 'MEDIUM',
});

describe('skill evidence and comparable periods', () => {
    it('preserves zero, treats one evaluation as insufficient and separates calendar periods', () => {
        expect(summarizeEvidence([row('a', 0, 12)]).score).toBeNull();
        expect(
            summarizeEvidence([row('a', 0, 12), row('b', 0, 13)]).score,
        ).toBe(0);
        expect(periodBounds(7, new Date('2026-12-13T18:00:00Z'))).toMatchObject(
            {
                currentStart: new Date('2026-12-07T17:00:00Z'),
                previousStart: new Date('2026-11-30T17:00:00Z'),
            },
        );
    });

    it('compares compatible evidence and omits ambiguous duplicates', () => {
        const skills = new Map<string, Skill>();
        const samples = [
            row('a', 4, 2),
            row('b', 6, 3),
            row('c', 7, 12),
            row('d', 9, 13),
            row('e', 0, 13),
            row('e', 10, 13),
        ];
        samples.forEach((sample, index) =>
            addEvidence(skills, 'topic', index % 2 ? ' SQL ' : 'sql', sample),
        );
        expect(skills.size).toBe(1);
        const skill = [...skills.values()][0];
        const start = new Date('2026-12-08T00:00:00Z');
        expect(summarizeSkill(skill, start)).toMatchObject({
            current: { count: 2, score: 8 },
            previous: { count: 2, score: 5 },
            delta: 3,
        });
        skill.evidence[0].instrument = 'PRACTICE:v2';
        expect(summarizeSkill(skill, start).delta).toBeNull();
        expect(evidenceTimeline([row('zero', 0, 3)])).toEqual([
            { day: '2026-12-03', count: 1, average: 0 },
        ]);
    });

    it('rejects client identity, invalid bounds and unsupported evidence', () => {
        expect(skillPeriodQuery.parse({})).toEqual({ days: 30 });
        expect(
            skillPeriodQuery.safeParse({ days: '7', userId: 'other' }).success,
        ).toBe(false);
        expect(
            skillDetailQuery.safeParse({ days: '999', page: '0' }).success,
        ).toBe(false);
        expect(
            competencyEvidenceSchema.safeParse({
                name: 'React',
                score: 0,
                coverageStatus: 'SUFFICIENT',
                confidence: 'HIGH',
                evidenceTurnIds: [],
            }).success,
        ).toBe(false);
    });
});
