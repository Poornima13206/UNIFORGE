import { Module } from '@nestjs/common';
import { StreaksModule } from '../streaks/streaks.module';
import { GitHubAdapter } from './adapters/github.adapter';
import { LeetCodeAdapter } from './adapters/leetcode.adapter';
import { SyncController } from './sync.controller';
import { SyncService } from './sync.service';

@Module({
  imports: [StreaksModule],
  controllers: [SyncController],
  providers: [LeetCodeAdapter, GitHubAdapter, SyncService],
  exports: [SyncService, LeetCodeAdapter, GitHubAdapter],
})
export class SyncModule {}
