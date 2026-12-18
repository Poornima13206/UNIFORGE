import { Module } from '@nestjs/common';
import { AchieversModule } from './achievers/achievers.module';
import { AiModule } from './ai/interview.module';
import { AlumniModule } from './alumni/alumni.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { AnnouncementsModule } from './announcements/announcements.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { CertificatesModule } from './certificates/certificates.module';
import { AppConfigModule } from './config/app-config.module';
import { ConnectionsModule } from './connections/connections.module';
import { ContestsModule } from './contests/contests.module';
import { DatabaseModule } from './database/database.module';
import { FacultyModule } from './faculty/faculty.module';
import { HealthModule } from './health/health.module';
import { JobsModule } from './jobs/jobs.module';
import { LeaderboardsModule } from './leaderboards/leaderboards.module';
import { NotificationsModule } from './notifications/notifications.module';
import { QueueModule } from './queue/queue.module';
import { QuizModule } from './quiz/quiz.module';
import { ReadinessModule } from './readiness/readiness.module';
import { ResumeModule } from './resume/resume.module';
import { RewardsModule } from './rewards/rewards.module';
import { RoadmapModule } from './roadmap/roadmap.module';
import { StorageModule } from './storage/storage.module';
import { StreaksModule } from './streaks/streaks.module';
import { StudentModule } from './student/student.module';
import { SyncModule } from './sync/sync.module';
import { UsersModule } from './users/users.module';
import { WeakTopicsModule } from './weak-topics/weak-topics.module';
import { PlacementModule } from './placement/placement.module';

@Module({
  imports: [
    AppConfigModule,
    DatabaseModule,
    QueueModule,
    StorageModule,
    AuditModule,
    NotificationsModule,
    AuthModule,
    HealthModule,
    UsersModule,
    StreaksModule,
    LeaderboardsModule,
    SyncModule,
    StudentModule,
    CertificatesModule,
    AnnouncementsModule,
    FacultyModule,
    RoadmapModule,
    RewardsModule,
    ConnectionsModule,
    ContestsModule,
    AchieversModule,
    AlumniModule,
    ReadinessModule,
    ResumeModule,
    AnalyticsModule,
    QuizModule,
    WeakTopicsModule,
    AiModule,
    JobsModule,
    PlacementModule,
  ],
})
export class AppModule {}
