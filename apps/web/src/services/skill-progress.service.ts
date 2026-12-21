import { getData } from '@/lib/api-client';
import { normalizeApiError } from '@/lib/api-error';
import type { ApiSuccessResponse } from '@/types/api';

export type SkillPeriod = 7 | 30 | 90;
export function skillPeriod(value: unknown): SkillPeriod {
    return value === '7' ? 7 : value === '90' ? 90 : 30;
}

export type SkillWindow = {
    score: number | null;
    count: number;
    confidence: 'INSUFFICIENT' | 'LOW' | 'MEDIUM' | 'HIGH';
};
export type SkillSummary = {
    id: string;
    kind: 'competency' | 'topic' | 'technology';
    label: string;
    current: SkillWindow;
    previous: SkillWindow;
    delta: number | null;
};
export type ScoreSeries = {
    average: number | null;
    points: { day: string; count: number; average: number }[];
};
type Activity = { interviews: number; practice: number };
export type SkillOverview = {
    days: SkillPeriod;
    trend?: { current: ScoreSeries; previous: ScoreSeries };
    skills: SkillSummary[];
    bounds: { previousStart: string; currentStart: string; through: string };
    activity: { current: Activity; previous: Activity };
};
export type SkillDetail = {
    skill: SkillSummary;
    bounds: SkillOverview['bounds'];
    timeline: { day: string; count: number; average: number }[];
    evidence: {
        source: 'INTERVIEW' | 'PRACTICE';
        sourceId: string;
        occurredAt: string;
        score: number;
        label: string;
        turnCount?: number;
    }[];
    pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
    };
};

async function read<T>(path: string): Promise<T> {
    try {
        const { data } = await getData<ApiSuccessResponse<T>>(path);
        return data;
    } catch (error) {
        throw normalizeApiError(error);
    }
}

export const skillProgressKeys = {
    overview: (days: SkillPeriod) =>
        ['skill-progress', 'overview', days] as const,
    detail: (id: string, days: SkillPeriod, page: number) =>
        ['skill-progress', 'detail', id, days, page] as const,
};

export function getSkillOverview(days: SkillPeriod) {
    return read<SkillOverview>(`/skill-progress?days=${days}`);
}
export function getSkillDetail(id: string, days: SkillPeriod, page: number) {
    return read<SkillDetail>(
        `/skill-progress/${encodeURIComponent(id)}?days=${days}&page=${page}`,
    );
}

export type SkillTarget = {
    id: string;
    title: string;
    company: string | null;
    requirements: { label: string; required: boolean }[];
    match: {
        cv: string;
        gaps: {
            name: string;
            importance: 'REQUIRED' | 'PREFERRED';
            explanation: string;
        }[];
    } | null;
};
export const getSkillTargets = () =>
    read<SkillTarget[]>('/skill-progress/targets');
