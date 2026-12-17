import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Response } from 'express';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators/auth.decorators';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AppConfigService } from '../config/app-config.service';
import { StartLeetCodeDto } from './dto/sync.dto';
import { SyncService } from './sync.service';

@Controller('student/accounts')
export class SyncController {
  constructor(
    private readonly syncService: SyncService,
    private readonly config: AppConfigService,
  ) {}

  @Post('leetcode/start')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('student')
  @HttpCode(HttpStatus.OK)
  startLeetCode(@CurrentUser() user: AuthUser, @Body() dto: StartLeetCodeDto) {
    return this.syncService.startLeetCodeVerification(user.userId, dto.username);
  }

  @Post('leetcode/verify')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('student')
  @HttpCode(HttpStatus.OK)
  verifyLeetCode(@CurrentUser() user: AuthUser) {
    return this.syncService.verifyLeetCodeAccount(user.userId);
  }

  @Post('leetcode/sync')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('student')
  @HttpCode(HttpStatus.OK)
  manualSyncLeetCode(@CurrentUser() user: AuthUser) {
    return this.syncService.manualSyncLeetCode(user.userId);
  }

  @Delete('leetcode')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('student')
  async disconnectLeetCode(@CurrentUser() user: AuthUser) {
    await this.syncService.disconnectAccount(user.userId, 'leetcode');
    return { message: 'LeetCode disconnected' };
  }

  @Get('github/connect')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('student')
  connectGitHub(@CurrentUser() user: AuthUser) {
    return this.syncService.getGitHubConnectUrl(user.userId);
  }

  @Post('github/username')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('student')
  @HttpCode(HttpStatus.OK)
  connectGitHubUsername(@CurrentUser() user: AuthUser, @Body() dto: StartLeetCodeDto) {
    return this.syncService.connectGitHubByUsername(user.userId, dto.username);
  }

  @Post('github/sync')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('student')
  @HttpCode(HttpStatus.OK)
  syncGitHub(@CurrentUser() user: AuthUser) {
    return this.syncService.syncStudentGitHub(user.userId);
  }

  @Get('github/callback')
  async githubCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') oauthError: string | undefined,
    @Res() res: Response,
  ) {
    if (oauthError || !code || !state) {
      const msg = encodeURIComponent(
        oauthError
          ? `GitHub authorization cancelled (${oauthError})`
          : 'Missing GitHub OAuth code or state',
      );
      return res.redirect(`${this.config.frontendUrl}/student/accounts?github_error=${msg}`);
    }

    try {
      await this.syncService.handleGitHubCallback(code, state);
      return res.redirect(`${this.config.frontendUrl}/student/accounts?github=connected`);
    } catch (err) {
      const msg = encodeURIComponent(
        err instanceof Error ? err.message : 'GitHub OAuth connection failed',
      );
      return res.redirect(`${this.config.frontendUrl}/student/accounts?github_error=${msg}`);
    }
  }

  @Delete('github')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('student')
  async disconnectGitHub(@CurrentUser() user: AuthUser) {
    await this.syncService.disconnectAccount(user.userId, 'github');
    return { message: 'GitHub disconnected' };
  }
}
