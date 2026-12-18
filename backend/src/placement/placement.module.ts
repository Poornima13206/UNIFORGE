import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { ExportsService } from '../common/services/exports.service';
import { PlacementController } from './placement.controller';
import { PlacementService } from './placement.service';

@Module({
  imports: [AuditModule],
  controllers: [PlacementController],
  providers: [PlacementService, ExportsService],
  exports: [PlacementService],
})
export class PlacementModule {}
