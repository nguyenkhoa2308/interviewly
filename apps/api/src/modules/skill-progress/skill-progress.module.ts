import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { QuestionBankModule } from '../question-bank/question-bank.module';
import { SkillProgressController } from './skill-progress.controller';
import { SkillProgressRepository } from './skill-progress.repository';
import { SkillProgressService } from './skill-progress.service';

@Module({
    imports: [AuthModule, QuestionBankModule],
    controllers: [SkillProgressController],
    providers: [SkillProgressRepository, SkillProgressService],
})
export class SkillProgressModule {}
