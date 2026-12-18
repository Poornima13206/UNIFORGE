import { Module } from '@nestjs/common';
import { ContestsModule } from '../contests/contests.module';
import { FacultyModule } from '../faculty/faculty.module';
import { LeaderboardsModule } from '../leaderboards/leaderboards.module';
import { RewardsModule } from '../rewards/rewards.module';
import { StreaksModule } from '../streaks/streaks.module';
import { SyncModule } from '../sync/sync.module';
import { PlacementModule } from '../placement/placement.module';
import { JobsService } from './jobs.service';

@Module({
  imports: [
    SyncModule,
    StreaksModule,
    LeaderboardsModule,
    FacultyModule,
    ContestsModule,
    RewardsModule,
    PlacementModule,
  ],
  providers: [JobsService],
  exports: [JobsService],
})
export class JobsModule {}
