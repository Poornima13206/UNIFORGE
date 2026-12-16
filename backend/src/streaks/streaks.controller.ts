import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators/auth.decorators';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { StreaksService } from './streaks.service';

@Controller('streaks')
@UseGuards(JwtAuthGuard, RolesGuard)
export class StreaksController {
  constructor(private readonly streaksService: StreaksService) {}

  @Get('me')
  @Roles('student')
  getMyStreak(@CurrentUser() user: AuthUser) {
    return this.streaksService.getMyStreak(user.userId);
  }
}
