import { Module } from '@nestjs/common';
import { RewardsModule } from '../rewards/rewards.module';
import { CertificatesController } from './certificates.controller';
import { CertificatesService } from './certificates.service';
import { ExportsService } from '../common/services/exports.service';

@Module({
  imports: [RewardsModule],
  controllers: [CertificatesController],
  providers: [CertificatesService, ExportsService],
  exports: [CertificatesService],
})
export class CertificatesModule {}
