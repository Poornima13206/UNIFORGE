import { Module } from '@nestjs/common';
import { LeaderboardsModule } from '../leaderboards/leaderboards.module';
import { StreaksModule } from '../streaks/streaks.module';
import { SyncModule } from '../sync/sync.module';
import { StudentController } from './student.controller';
import { StudentService } from './student.service';

@Module({
  imports: [StreaksModule, LeaderboardsModule, SyncModule],
  controllers: [StudentController],
  providers: [StudentService],
  exports: [StudentService],
})
export class StudentModule {}
