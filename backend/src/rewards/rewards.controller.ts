import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators/auth.decorators';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { RewardsService } from './rewards.service';

@Controller('rewards')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RewardsController {
  constructor(private readonly rewardsService: RewardsService) {}

  @Get('me')
  @Roles('student')
  getMyRewards(@CurrentUser() user: AuthUser) {
    return this.rewardsService.getRewardsOverview(user.userId);
  }

  @Post('characters/:id/unlock')
  @HttpCode(HttpStatus.OK)
  @Roles('student')
  unlockCharacter(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) characterId: string) {
    return this.rewardsService.unlockCharacter(user.userId, characterId);
  }

  @Post('characters/:id/equip')
  @HttpCode(HttpStatus.OK)
  @Roles('student')
  async equipCharacter(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) characterId: string,
  ) {
    await this.rewardsService.equipCharacter(user.userId, characterId);
    return { message: 'Character equipped' };
  }
}
