import {
    BadRequestException,
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    Param,
    ParseUUIDPipe,
    Post,
    Query,
    UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { z } from 'zod';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { AuthUser } from '../auth/types/auth-user.type';
import {
    practiceDeleteSchema,
    practiceHistoryQuerySchema,
    practiceRoundQuerySchema,
    practiceStatsQuerySchema,
    practiceSubmitSchema,
} from './practice.contract';
import { PracticeService } from './practice.service';

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
    const result = schema.safeParse(value);
    if (!result.success)
        throw new BadRequestException('Dữ liệu luyện tập không hợp lệ.');
    return result.data;
}

@Controller('practice')
@UseGuards(JwtAuthGuard)
export class PracticeController {
    constructor(private readonly practice: PracticeService) {}

    @Get('topic-groups')
    topicGroups() {
        return this.practice.topicGroups();
    }

    @Get('round')
    round(@CurrentUser() user: AuthUser, @Query() query: unknown) {
        return this.practice.round(
            user.id,
            parse(practiceRoundQuerySchema, query),
        );
    }

    @Get('questions/:id')
    question(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
        return this.practice.question(id);
    }

    @Get('attempts')
    history(@CurrentUser() user: AuthUser, @Query() query: unknown) {
        return this.practice.history(
            user.id,
            parse(practiceHistoryQuerySchema, query),
        );
    }

    @Delete('attempts')
    deleteAttempts(@CurrentUser() user: AuthUser, @Body() body: unknown) {
        return this.practice.deleteAttempts(
            user.id,
            parse(practiceDeleteSchema, body),
        );
    }

    @Get('stats')
    stats(@CurrentUser() user: AuthUser, @Query() query: unknown) {
        return this.practice.stats(
            user.id,
            parse(practiceStatsQuerySchema, query),
        );
    }

    @Get('saved-summary')
    savedSummary(@CurrentUser() user: AuthUser) {
        return this.practice.savedSummary(user.id);
    }

    @Get('attempts/:id')
    detail(
        @CurrentUser() user: AuthUser,
        @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    ) {
        return this.practice.detail(user.id, id);
    }

    @Post('attempts')
    @HttpCode(200)
    @Throttle({ default: { limit: 6, ttl: 60_000 } })
    submit(@CurrentUser() user: AuthUser, @Body() body: unknown) {
        return this.practice.submit(user.id, parse(practiceSubmitSchema, body));
    }

    @Post('attempts/:id/retry')
    @HttpCode(200)
    @Throttle({ default: { limit: 6, ttl: 60_000 } })
    retry(
        @CurrentUser() user: AuthUser,
        @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    ) {
        return this.practice.retry(user.id, id);
    }
}
