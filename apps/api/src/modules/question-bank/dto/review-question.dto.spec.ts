import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ReviewQuestionDto } from './review-question.dto';

describe('ReviewQuestionDto', () => {
    it('rejects a blank reason when one is supplied', async () => {
        const dto = plainToInstance(ReviewQuestionDto, {
            action: 'REJECT',
            expectedContentVersion: 1,
            expectedRubricVersion: 1,
            reason: '   ',
        });
        expect(await validate(dto)).not.toHaveLength(0);
    });

    it('does not define actor identity or lifecycle status input fields', () => {
        expect(new ReviewQuestionDto()).not.toHaveProperty('actorId');
        expect(new ReviewQuestionDto()).not.toHaveProperty('actorRole');
        expect(new ReviewQuestionDto()).not.toHaveProperty('reviewStatus');
        expect(new ReviewQuestionDto()).not.toHaveProperty('publicationStatus');
    });
});
