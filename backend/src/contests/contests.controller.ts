import {
  Body,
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
import { ContestsService, CreateContestDto } from './contests.service';

@Controller('contests')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ContestsController {
  constructor(private readonly contestsService: ContestsService) {}

  @Post()
  @Roles('admin')
  createContest(@CurrentUser() admin: AuthUser, @Body() dto: CreateContestDto) {
    return this.contestsService.createContest(admin.userId, dto);
  }

  @Post(':id/publish')
  @Roles('admin')
  publishContest(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.contestsService.publishContest(admin.userId, id);
  }

  @Get()
  listContests(@CurrentUser() user: AuthUser) {
    return this.contestsService.listContests(user.role === 'student' ? user.userId : undefined);
  }

  @Post(':id/join')
  @HttpCode(HttpStatus.OK)
  @Roles('student')
  joinContest(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.contestsService.joinContest(id, user.userId);
  }

  @Get(':id/leaderboard')
  getLeaderboard(@Param('id', ParseUUIDPipe) id: string) {
    return this.contestsService.getContestLeaderboard(id);
  }
}
