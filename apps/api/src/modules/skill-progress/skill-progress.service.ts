import { Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { practiceSnapshotSchema } from '../question-bank/practice.contract';
import {
    questionTechnologies,
    technologiesForQuestion,
} from '../question-bank/question-technology-facets';
import {
    addEvidence,
    evidenceTimeline,
    normalizeLabel,
    periodBounds,
    summarizeSkill,
    uniqueEvidence,
    type Evidence,
    type Skill,
} from './skill-progress.analysis';
import { competencyEvidenceSchema } from './skill-progress.contract';
import { SkillProgressRepository } from './skill-progress.repository';

const reportSchema = z.object({
    schemaVersion: z.literal(2),
    competencies: z.array(z.unknown()).max(80),
});
const technologyByLabel = new Map(
    questionTechnologies.map((item) => [normalizeLabel(item.label), item]),
);

@Injectable()
export class SkillProgressService {
    constructor(private readonly repository: SkillProgressRepository) {}

    async targets(userId: string) {
        const targets = await this.repository.targets(userId);
        return targets.map(
            ({ id, title, company, updatedAt, analyses: [analysis] }) => {
                const requirements = new Map<
                    string,
                    { label: string; required: boolean }
                >();
                const valid =
                    analysis?.status === 'COMPLETED' &&
                    analysis.createdAt >= updatedAt;
                if (valid) {
                    for (const [required, items] of [
                        [true, analysis.requiredSkills],
                        [false, analysis.preferredSkills],
                    ] as const) {
                        if (!Array.isArray(items)) continue;
                        for (const item of items) {
                            if (typeof item !== 'string' || !item.trim())
                                continue;
                            const key = normalizeLabel(item);
                            if (!requirements.has(key))
                                requirements.set(key, {
                                    label: item.trim(),
                                    required,
                                });
                        }
                    }
                }
                const match = valid ? analysis.matches[0] : undefined;
                const gaps =
                    match?.jdUpdatedAtSnapshot.getTime() === updatedAt.getTime()
                        ? z
                              .array(
                                  z.object({
                                      name: z.string(),
                                      importance: z.enum([
                                          'REQUIRED',
                                          'PREFERRED',
                                      ]),
                                      explanation: z.string(),
                                  }),
                              )
                              .safeParse(match.skillGaps)
                        : null;
                return {
                    id,
                    title,
                    company,
                    requirements: [...requirements.values()],
                    match:
                        match && gaps?.success
                            ? { cv: match.cvNameSnapshot, gaps: gaps.data }
                            : null,
                };
            },
        );
    }

    async overview(userId: string, days: number) {
        const { bounds, skills, activity } = await this.project(userId, days);
        const summaries = [...skills.values()]
            .map((skill) => summarizeSkill(skill, bounds.currentStart))
            .sort(
                (a, b) =>
                    (b.current.score ?? -1) - (a.current.score ?? -1) ||
                    a.label.localeCompare(b.label, 'vi'),
            );
        const evidence = [
            ...new Set(
                [...skills.values()].flatMap((skill) =>
                    uniqueEvidence(skill.evidence),
                ),
            ),
        ];
        const series = (rows: Evidence[]) => ({
            average: rows.length
                ? rows.reduce((sum, row) => sum + row.score, 0) / rows.length
                : null,
            points: evidenceTimeline(rows),
        });
        return {
            days,
            bounds,
            activity,
            skills: summaries,
            trend: {
                current: series(
                    evidence.filter(
                        ({ occurredAt }) => occurredAt >= bounds.currentStart,
                    ),
                ),
                previous: series(
                    evidence.filter(
                        ({ occurredAt }) => occurredAt < bounds.currentStart,
                    ),
                ),
            },
        };
    }

    async detail(userId: string, id: string, days: number, page: number) {
        const { bounds, skills } = await this.project(userId, days);
        const skill = skills.get(id);
        if (!skill)
            throw new NotFoundException(
                'Không tìm thấy bằng chứng kỹ năng trong khoảng thời gian này.',
            );
        const rows = uniqueEvidence(skill.evidence).sort(
            (a, b) =>
                b.occurredAt.getTime() - a.occurredAt.getTime() ||
                a.sourceId.localeCompare(b.sourceId),
        );
        const limit = 10;
        return {
            skill: summarizeSkill(skill, bounds.currentStart),
            bounds,
            timeline: evidenceTimeline(rows),
            evidence: rows
                .slice((page - 1) * limit, page * limit)
                .map(
                    ({
                        source,
                        sourceId,
                        occurredAt,
                        score,
                        label,
                        turnCount,
                    }) => ({
                        source,
                        sourceId,
                        occurredAt,
                        score,
                        label,
                        turnCount,
                    }),
                ),
            pagination: {
                page,
                limit,
                total: rows.length,
                totalPages: Math.ceil(rows.length / limit),
            },
        };
    }

    private async project(userId: string, days: number) {
        const bounds = periodBounds(days);
        const [interviews, attempts] = await this.repository.read(
            userId,
            bounds.previousStart,
            bounds.through,
        );
        const skills = new Map<string, Skill>();
        const activity = {
            current: { interviews: 0, practice: 0 },
            previous: { interviews: 0, practice: 0 },
        };
        for (const item of interviews) {
            if (!item.completedAt) continue;
            activity[
                item.completedAt >= bounds.currentStart ? 'current' : 'previous'
            ].interviews++;
            const report = reportSchema.safeParse(item.reportData);
            if (!report.success) continue;
            const { targetRole, targetLevel, interviewType } = item.interview;
            const turnIds = new Set(item.session.turns.map(({ id }) => id));
            for (const entry of report.data.competencies) {
                const competency =
                    competencyEvidenceSchema.safeParse(entry).data;
                if (
                    !competency ||
                    competency.evidenceTurnIds.some((id) => !turnIds.has(id))
                )
                    continue;
                const technology = technologyByLabel.get(
                    normalizeLabel(competency.name),
                );
                const evidence: Evidence = {
                    source: 'INTERVIEW',
                    sourceId: item.interviewId,
                    occurredAt: item.completedAt,
                    score: competency.score,
                    instrument: JSON.stringify([
                        'INTERVIEW',
                        item.rubricVersion,
                        normalizeLabel(targetRole),
                        targetLevel,
                        interviewType,
                    ]),
                    label: targetRole,
                    turnCount: new Set(competency.evidenceTurnIds).size,
                    confidence:
                        competency.coverageStatus === 'PARTIAL'
                            ? 'LOW'
                            : competency.confidence,
                };
                addEvidence(
                    skills,
                    technology ? 'technology' : 'competency',
                    technology?.label ?? competency.name,
                    evidence,
                );
            }
        }
        for (const item of attempts) {
            if (!item.completedAt) continue;
            const snapshot = practiceSnapshotSchema.safeParse(
                item.questionSnapshot,
            ).data;
            const versionsMatch =
                snapshot?.contentVersion === item.question.contentVersion &&
                snapshot.rubricVersion === item.question.rubricVersion;
            // A private draft snapshot must not become visible via a different published version.
            if (
                snapshot?.publicationStatus === 'DRAFT' &&
                item.question.publicationStatus === 'PUBLISHED' &&
                !versionsMatch
            )
                continue;
            activity[
                item.completedAt >= bounds.currentStart ? 'current' : 'previous'
            ].practice++;
            const score = item.score?.toNumber();
            if (
                !snapshot ||
                score === undefined ||
                !Number.isFinite(score) ||
                score < 0 ||
                score > 10
            )
                continue;
            const evidence: Evidence = {
                source: 'PRACTICE',
                sourceId: item.id,
                occurredAt: item.completedAt,
                score,
                instrument: JSON.stringify([
                    'PRACTICE',
                    item.evaluationVersion,
                    snapshot.category,
                    snapshot.difficulty,
                ]),
                label: snapshot.content.slice(0, 240),
                confidence: 'MEDIUM',
            };
            addEvidence(skills, 'topic', snapshot.topic, evidence);
            if (snapshot.technologyKey === undefined && !versionsMatch)
                continue;
            const technologies =
                snapshot.technologyKey === undefined
                    ? technologiesForQuestion(item.question)
                    : questionTechnologies.filter(
                          ({ value }) => value === snapshot.technologyKey,
                      );
            if (technologies.length === 1)
                addEvidence(
                    skills,
                    'technology',
                    technologies[0].label,
                    evidence,
                );
        }
        return { bounds, skills, activity };
    }
}
