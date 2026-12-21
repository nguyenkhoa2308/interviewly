import {
    BadRequestException,
    Controller,
    Get,
    Param,
    Query,
    UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { AuthUser } from '../auth/types/auth-user.type';
import {
    skillDetailQuery,
    skillId,
    skillPeriodQuery,
} from './skill-progress.contract';
import { SkillProgressService } from './skill-progress.service';

@Controller('skill-progress')
@UseGuards(JwtAuthGuard)
export class SkillProgressController {
    constructor(private readonly service: SkillProgressService) {}

    @Get()
    overview(@CurrentUser() user: AuthUser, @Query() query: unknown) {
        const input = skillPeriodQuery.safeParse(query);
        if (!input.success)
            throw new BadRequestException('Khoảng thời gian không hợp lệ.');
        return this.service.overview(user.id, input.data.days);
    }

    @Get('targets')
    targets(@CurrentUser() user: AuthUser) {
        return this.service.targets(user.id);
    }

    @Get(':id')
    detail(
        @CurrentUser() user: AuthUser,
        @Param('id') id: string,
        @Query() query: unknown,
    ) {
        const input = skillDetailQuery.safeParse(query);
        if (!input.success || !skillId.safeParse(id).success)
            throw new BadRequestException('Bộ lọc kỹ năng không hợp lệ.');
        return this.service.detail(
            user.id,
            id,
            input.data.days,
            input.data.page,
        );
    }
}
