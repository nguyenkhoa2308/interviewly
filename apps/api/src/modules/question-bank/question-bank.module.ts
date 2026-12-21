import { Module } from '@nestjs/common';
import { TrustedReviewPrismaService } from '../../prisma/trusted-review-prisma.service';
import { AuthModule } from '../auth/auth.module';
import { AiModule } from '../ai/ai.module';
import { PracticeController } from './practice.controller';
import { PracticeService } from './practice.service';
import { AdminQuestionController } from './admin-question.controller';
import { AdminQuestionQueryService } from './admin-question-query.service';
import { QuestionBankController } from './question-bank.controller';
import { QuestionBankService } from './question-bank.service';
import { QuestionReviewCommandService } from './question-review-command.service';

@Module({
    imports: [AuthModule, AiModule],
    controllers: [
        QuestionBankController,
        AdminQuestionController,
        PracticeController,
    ],
    providers: [
        QuestionBankService,
        PracticeService,
        AdminQuestionQueryService,
        QuestionReviewCommandService,
        TrustedReviewPrismaService,
    ],
    exports: [QuestionBankService],
})
export class QuestionBankModule {}
