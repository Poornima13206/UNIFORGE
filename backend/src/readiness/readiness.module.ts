import { Controller, Get, Module, Post, UseGuards } from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators/auth.decorators';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ReadinessService } from './readiness.service';

@Controller('readiness')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReadinessController {
  constructor(private readonly readinessService: ReadinessService) {}

  @Get('me')
  @Roles('student')
  getMyReadiness(@CurrentUser() user: AuthUser) {
    return this.readinessService.getMyReadiness(user.userId);
  }

  @Post('recompute')
  @Roles('student')
  recomputeMine(@CurrentUser() user: AuthUser) {
    return this.readinessService.recomputeForStudent(user.userId);
  }
}

@Module({
  controllers: [ReadinessController],
  providers: [ReadinessService],
  exports: [ReadinessService],
})
export class ReadinessModule {}
