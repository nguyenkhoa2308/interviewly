import { z } from 'zod';

export const skillPeriodQuery = z.strictObject({
    days: z.enum(['7', '30', '90']).default('30').transform(Number),
});

export const skillDetailQuery = skillPeriodQuery.extend({
    page: z
        .string()
        .regex(/^[1-9]\d{0,4}$/)
        .default('1')
        .transform(Number),
});
export const skillId = z
    .string()
    .regex(/^(competency|topic|technology)-[a-f0-9]{24}$/);

export const competencyEvidenceSchema = z.object({
    name: z.string().trim().min(1).max(200),
    score: z.number().min(0).max(10),
    coverageStatus: z.enum(['SUFFICIENT', 'PARTIAL']),
    confidence: z.enum(['HIGH', 'MEDIUM', 'LOW']),
    evidenceTurnIds: z.array(z.uuid()).min(1).max(30),
});
