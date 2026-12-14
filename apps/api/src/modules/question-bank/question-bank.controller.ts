import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    ParseUUIDPipe,
    Post,
    Query,
    UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { AuthUser } from '../auth/types/auth-user.type';
import { BookmarkQuestionDto } from './dto/bookmark-question.dto';
import {
    ListQuestionsQueryDto,
    QuestionFilterOptionsQueryDto,
} from './dto/list-questions-query.dto';
import { QuestionBankService } from './question-bank.service';

@ApiTags('Question Bank')
@Controller('questions')
@UseGuards(JwtAuthGuard)
export class QuestionBankController {
    constructor(private readonly questionBankService: QuestionBankService) {}

    @Get()
    @ApiOperation({ summary: 'Danh sách câu hỏi đã xuất bản' })
    list(@CurrentUser() user: AuthUser, @Query() query: ListQuestionsQueryDto) {
        return this.questionBankService.list(user.id, query);
    }

    @Get('bookmarks')
    @ApiOperation({ summary: 'Danh sách câu hỏi đã lưu của tôi' })
    listBookmarks(
        @CurrentUser() user: AuthUser,
        @Query() query: ListQuestionsQueryDto,
    ) {
        return this.questionBankService.listBookmarks(user.id, query);
    }

    @Get('summary')
    @ApiOperation({ summary: 'Tổng quan ngân hàng câu hỏi của người dùng' })
    summary(@CurrentUser() user: AuthUser) {
        return this.questionBankService.summary(user.id);
    }

    @Get('filter-options')
    @ApiOperation({ summary: 'Các lựa chọn bộ lọc từ ngân hàng câu hỏi' })
    filterOptions(@Query() query: QuestionFilterOptionsQueryDto) {
        return this.questionBankService.filterOptions(query.topicGroup);
    }

    @Get('random')
    @ApiOperation({ summary: 'Chọn ngẫu nhiên một câu hỏi có thể truy cập' })
    random(@CurrentUser() user: AuthUser) {
        return this.questionBankService.random(user.id);
    }

    @Post(':id/bookmark')
    @ApiOperation({ summary: 'Lưu một câu hỏi' })
    bookmark(
        @CurrentUser() user: AuthUser,
        @Param('id', new ParseUUIDPipe({ version: '4' })) questionId: string,
        @Body() _body: BookmarkQuestionDto,
    ) {
        return this.questionBankService.bookmark(user.id, questionId);
    }

    @Delete(':id/bookmark')
    @ApiOperation({ summary: 'Bỏ lưu một câu hỏi' })
    unbookmark(
        @CurrentUser() user: AuthUser,
        @Param('id', new ParseUUIDPipe({ version: '4' })) questionId: string,
    ) {
        return this.questionBankService.unbookmark(user.id, questionId);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Chi tiết câu hỏi đã xuất bản' })
    detail(
        @CurrentUser() user: AuthUser,
        @Param('id', new ParseUUIDPipe({ version: '4' })) questionId: string,
    ) {
        return this.questionBankService.detail(user.id, questionId);
    }
}
