import { Module } from '@nestjs/common';
import { ExportsService } from '../common/services/exports.service';
import { AchieversController } from './achievers.controller';
import { AchieversService } from './achievers.service';

@Module({
  controllers: [AchieversController],
  providers: [AchieversService, ExportsService],
  exports: [AchieversService, ExportsService],
})
export class AchieversModule {}
