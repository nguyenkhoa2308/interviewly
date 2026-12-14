import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
    IsEnum,
    IsInt,
    IsOptional,
    IsString,
    MaxLength,
    Min,
    MinLength,
} from 'class-validator';
import { QuestionReviewAction } from '../../../generated/prisma/client';

export class ReviewQuestionDto {
    @ApiProperty({ enum: QuestionReviewAction })
    @IsEnum(QuestionReviewAction)
    action!: QuestionReviewAction;

    @ApiProperty({ minimum: 1 })
    @Type(() => Number)
    @IsInt()
    @Min(1)
    expectedContentVersion!: number;

    @ApiProperty({ minimum: 1 })
    @Type(() => Number)
    @IsInt()
    @Min(1)
    expectedRubricVersion!: number;

    @ApiPropertyOptional({ maxLength: 2000 })
    @IsOptional()
    @Transform(({ value }: { value: unknown }) =>
        typeof value === 'string' ? value.trim() : value,
    )
    @IsString()
    @MinLength(1)
    @MaxLength(2000)
    reason?: string;
}
