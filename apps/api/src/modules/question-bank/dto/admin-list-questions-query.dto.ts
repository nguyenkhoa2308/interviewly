import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
    IsEnum,
    IsInt,
    IsOptional,
    IsString,
    Max,
    MaxLength,
    Min,
} from 'class-validator';
import {
    Difficulty,
    QuestionCategory,
    QuestionPublicationStatus,
    QuestionReviewStatus,
} from '../../../generated/prisma/client';

export enum AdminQuestionSort {
    UPDATED_DESC = 'UPDATED_DESC',
    UPDATED_ASC = 'UPDATED_ASC',
    CREATED_DESC = 'CREATED_DESC',
    EXTERNAL_KEY_ASC = 'EXTERNAL_KEY_ASC',
}

const trim = ({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value;

export class AdminListQuestionsQueryDto {
    @ApiPropertyOptional({ maxLength: 100 })
    @IsOptional()
    @Transform(trim)
    @IsString()
    @MaxLength(100)
    search?: string;

    @IsOptional()
    @Transform(trim)
    @IsString()
    @MaxLength(180)
    topic?: string;

    @IsOptional()
    @IsEnum(QuestionCategory)
    category?: QuestionCategory;

    @IsOptional()
    @IsEnum(Difficulty)
    difficulty?: Difficulty;

    @IsOptional()
    @IsEnum(QuestionReviewStatus)
    reviewStatus?: QuestionReviewStatus;

    @IsOptional()
    @IsEnum(QuestionPublicationStatus)
    publicationStatus?: QuestionPublicationStatus;

    @IsOptional()
    @IsEnum(AdminQuestionSort)
    sort: AdminQuestionSort = AdminQuestionSort.UPDATED_DESC;

    @Type(() => Number)
    @IsInt()
    @Min(1)
    page = 1;

    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(50)
    limit = 20;
}
