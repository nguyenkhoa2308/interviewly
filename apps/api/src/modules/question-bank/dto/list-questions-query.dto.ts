import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
    ArrayMaxSize,
    IsArray,
    IsBoolean,
    IsEnum,
    IsIn,
    IsInt,
    IsOptional,
    IsString,
    Max,
    MaxLength,
    Min,
} from 'class-validator';
import {
    ExperienceLevel,
    QuestionCategory,
} from '../../../generated/prisma/client';
import {
    practiceTopicGroupKeys,
    type PracticeTopicGroup,
} from '../practice-topic-groups';

export enum CatalogQuestionDifficulty {
    EASY = 'EASY',
    MEDIUM = 'MEDIUM',
    HARD = 'HARD',
}

export enum QuestionListSort {
    NEWEST = 'NEWEST',
    OLDEST = 'OLDEST',
    TOPIC_ASC = 'TOPIC_ASC',
}

const trim = ({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value;

const queryBoolean = ({ value }: { value: unknown }) => {
    if (value === 'true') return true;
    if (value === 'false') return false;
    return value;
};

const stringList = ({ value }: { value: unknown }) => {
    const values = Array.isArray(value) ? value : [value];
    return values
        .flatMap((item) => (typeof item === 'string' ? item.split(',') : []))
        .map((item) => item.trim())
        .filter(Boolean);
};

const exactStringList = ({ value }: { value: unknown }) =>
    (Array.isArray(value) ? value : [value]).map((item: unknown) =>
        typeof item === 'string' ? item.trim() : item,
    );

export class QuestionFilterOptionsQueryDto {
    @ApiPropertyOptional({ enum: practiceTopicGroupKeys })
    @IsOptional()
    @IsIn(practiceTopicGroupKeys)
    topicGroup?: PracticeTopicGroup;
}

export class ListQuestionsQueryDto extends QuestionFilterOptionsQueryDto {
    @ApiPropertyOptional({ maxLength: 100 })
    @IsOptional()
    @Transform(trim)
    @IsString()
    @MaxLength(100)
    search?: string;

    @ApiPropertyOptional({ enum: QuestionCategory })
    @IsOptional()
    @IsEnum(QuestionCategory)
    category?: QuestionCategory;

    @ApiPropertyOptional({ maxLength: 150 })
    @IsOptional()
    @Transform(trim)
    @IsString()
    @MaxLength(150)
    topic?: string;

    @ApiPropertyOptional({ enum: CatalogQuestionDifficulty })
    @IsOptional()
    @IsEnum(CatalogQuestionDifficulty)
    difficulty?: CatalogQuestionDifficulty;

    @ApiPropertyOptional({ maxLength: 150 })
    @IsOptional()
    @Transform(trim)
    @IsString()
    @MaxLength(150)
    targetRole?: string;

    @ApiPropertyOptional({ enum: ExperienceLevel })
    @IsOptional()
    @IsEnum(ExperienceLevel)
    experienceLevel?: ExperienceLevel;

    @ApiPropertyOptional({ type: [String], maxItems: 50 })
    @IsOptional()
    @Transform(stringList)
    @IsArray()
    @ArrayMaxSize(50)
    @IsString({ each: true })
    @MaxLength(180, { each: true })
    technologies?: string[];

    @ApiPropertyOptional({ type: [String], maxItems: 50 })
    @IsOptional()
    @Transform(exactStringList)
    @IsArray()
    @ArrayMaxSize(50)
    @IsString({ each: true })
    @MaxLength(150, { each: true })
    topics?: string[];

    @ApiPropertyOptional({ type: [String], maxItems: 50 })
    @IsOptional()
    @Transform(exactStringList)
    @IsArray()
    @ArrayMaxSize(50)
    @IsString({ each: true })
    @MaxLength(150, { each: true })
    targetRoles?: string[];

    @ApiPropertyOptional({ enum: ExperienceLevel, isArray: true, maxItems: 10 })
    @IsOptional()
    @Transform(stringList)
    @IsArray()
    @ArrayMaxSize(10)
    @IsEnum(ExperienceLevel, { each: true })
    experienceLevels?: ExperienceLevel[];

    @ApiPropertyOptional({ type: Boolean })
    @IsOptional()
    @Transform(queryBoolean)
    @IsBoolean()
    bookmarked?: boolean;

    @ApiPropertyOptional({ type: Boolean })
    @IsOptional()
    @Transform(queryBoolean)
    @IsBoolean()
    practiced?: boolean;

    @ApiPropertyOptional({
        enum: QuestionListSort,
        default: QuestionListSort.NEWEST,
    })
    @IsOptional()
    @IsEnum(QuestionListSort)
    sort: QuestionListSort = QuestionListSort.NEWEST;

    @ApiPropertyOptional({ default: 1, minimum: 1 })
    @Type(() => Number)
    @IsInt()
    @Min(1)
    page = 1;

    @ApiPropertyOptional({ default: 12, minimum: 1, maximum: 50 })
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(50)
    limit = 12;
}
