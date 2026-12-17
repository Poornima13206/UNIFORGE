import { Body, Controller, Get, Patch, Query, UseGuards } from '@nestjs/common';
import { IsBoolean } from 'class-validator';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators/auth.decorators';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import {
  LeaderboardCategory,
  LeaderboardPeriod,
  LeaderboardScope,
  LeaderboardsService,
} from './leaderboards.service';

class UpdateVisibilityDto {
  @IsBoolean()
  hideFromLeaderboard!: boolean;
}

@Controller('leaderboards')
@UseGuards(JwtAuthGuard, RolesGuard)
export class LeaderboardsController {
  constructor(private readonly leaderboardsService: LeaderboardsService) {}

  @Get()
  getLeaderboard(
    @Query('scope') scope: LeaderboardScope = 'college',
    @Query('period') period: LeaderboardPeriod = 'all_time',
    @Query('category') category: LeaderboardCategory = 'overall',
    @Query('branch') branch?: string,
    @Query('year') year?: string,
    @Query('section') section?: string,
    @Query('batch') batch?: string,
  ) {
    return this.leaderboardsService.getBoard({
      scope,
      period,
      category,
      branch,
      year: year ? Number(year) : undefined,
      section,
      batch: batch ? Number(batch) : undefined,
    });
  }

  @Get('most-improved')
  getMostImproved(
    @Query('scope') scope: LeaderboardScope = 'college',
    @Query('branch') branch?: string,
    @Query('year') year?: string,
    @Query('section') section?: string,
    @Query('batch') batch?: string,
  ) {
    return this.leaderboardsService.getBoard({
      scope,
      period: 'most_improved',
      branch,
      year: year ? Number(year) : undefined,
      section,
      batch: batch ? Number(batch) : undefined,
    });
  }

  @Get('me/rank')
  @Roles('student')
  getOwnRank(@CurrentUser() user: AuthUser) {
    return this.leaderboardsService.getOwnRank(user.userId);
  }

  @Patch('visibility')
  @Roles('student')
  async setVisibility(@CurrentUser() user: AuthUser, @Body() dto: UpdateVisibilityDto) {
    await this.leaderboardsService.setVisibility(user.userId, dto.hideFromLeaderboard);
    return { hideFromLeaderboard: dto.hideFromLeaderboard };
  }
}
