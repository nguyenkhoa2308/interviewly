import {
    Body,
    Controller,
    Get,
    Param,
    ParseUUIDPipe,
    Post,
    Query,
    UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../../generated/prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { AuthUser } from '../auth/types/auth-user.type';
import { AdminQuestionQueryService } from './admin-question-query.service';
import { AdminListQuestionsQueryDto } from './dto/admin-list-questions-query.dto';
import { PublishQuestionDto } from './dto/publish-question.dto';
import { ReviewQuestionDto } from './dto/review-question.dto';
import { QuestionReviewCommandService } from './question-review-command.service';

@ApiTags('Admin Question Review')
@Controller('admin/questions')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminQuestionController {
    constructor(
        private readonly queries: AdminQuestionQueryService,
        private readonly commands: QuestionReviewCommandService,
    ) {}

    @Get()
    @ApiOperation({ summary: 'List Questions in the review queue' })
    list(@Query() query: AdminListQuestionsQueryDto) {
        return this.queries.list(query);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Read full Question review details and history' })
    detail(
        @Param('id', new ParseUUIDPipe({ version: '4' })) questionId: string,
    ) {
        return this.queries.detail(questionId);
    }

    @Post(':id/review')
    @ApiOperation({ summary: 'Apply an atomic Question review transition' })
    review(
        @CurrentUser() actor: AuthUser,
        @Param('id', new ParseUUIDPipe({ version: '4' })) questionId: string,
        @Body() command: ReviewQuestionDto,
    ) {
        return this.commands.review(questionId, actor.id, command);
    }

    @Post(':id/publish')
    @ApiOperation({ summary: 'Publish a separately approved Question' })
    publish(
        @Param('id', new ParseUUIDPipe({ version: '4' })) questionId: string,
        @Body() command: PublishQuestionDto,
    ) {
        return this.commands.publish(
            questionId,
            command.expectedContentVersion,
            command.expectedRubricVersion,
        );
    }
}
