import { SkillProgressService } from './skill-progress.service';
import type { SkillProgressRepository } from './skill-progress.repository';
it('only uses current JD analysis and strips private fields from matching evidence', async () => {
    const updatedAt = new Date(100);
    const analysis = {
        createdAt: updatedAt,
        status: 'COMPLETED',
        requiredSkills: ['React'],
        preferredSkills: [' react ', 'SQL'],
        matches: [
            {
                jdUpdatedAtSnapshot: updatedAt,
                cvNameSnapshot: 'CV',
                skillGaps: [
                    {
                        name: 'React',
                        importance: 'REQUIRED',
                        explanation: 'Missing',
                        secret: 'hidden',
                    },
                ],
            },
        ],
    };
    const targets = async (user: string) => {
        expect(user).toBe('owner');
        return [
            { updatedAt, analyses: [analysis] },
            { updatedAt: new Date(200), analyses: [analysis] },
        ];
    };
    const [current, stale] = await new SkillProgressService({
        targets,
    } as unknown as SkillProgressRepository).targets('owner');
    expect(current.requirements).toEqual([
        { label: 'React', required: true },
        { label: 'SQL', required: false },
    ]);
    expect(current.match?.gaps).toEqual([
        { name: 'React', importance: 'REQUIRED', explanation: 'Missing' },
    ]);
    expect(stale.requirements).toEqual([]);
    expect(stale.match).toBeNull();
});
