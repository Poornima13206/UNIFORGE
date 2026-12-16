import {
  Body,
  Controller,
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
import { AchieversService, FinalizeListDto, ShortlistStudentDto } from './achievers.service';

@Controller('achievers')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AchieversController {
  constructor(private readonly achieversService: AchieversService) {}

  @Get('verified')
  @Roles('faculty', 'admin')
  listVerified(
    @CurrentUser() actor: AuthUser,
    @Query('academicYear') academicYear?: string,
    @Query('category') category?: string,
    @Query('level') level?: string,
  ) {
    return this.achieversService.listVerifiedAchievements(actor, {
      academicYear,
      category,
      level,
    });
  }

  @Post('shortlist')
  @HttpCode(HttpStatus.OK)
  @Roles('faculty', 'admin')
  shortlist(@CurrentUser() actor: AuthUser, @Body() dto: ShortlistStudentDto) {
    return this.achieversService.shortlistStudent(actor, dto);
  }

  @Get('best-outgoing')
  @Roles('faculty', 'admin')
  getBestOutgoing(
    @CurrentUser() actor: AuthUser,
    @Query('academicYear') academicYear = '2026-27',
    @Query('includeAllYears') includeAllYears = 'false',
  ) {
    return this.achieversService.getBestOutgoingScores(
      actor,
      academicYear,
      includeAllYears === 'true',
    );
  }

  @Post('finalize')
  @HttpCode(HttpStatus.OK)
  @Roles('admin')
  finalize(@CurrentUser() admin: AuthUser, @Body() dto: FinalizeListDto) {
    return this.achieversService.finalizeList(admin.userId, dto);
  }

  @Get('export')
  @Roles('faculty', 'admin')
  async exportList(
    @CurrentUser() actor: AuthUser,
    @Res() res: Response,
    @Query('listType') listType: 'achievers_meet' | 'best_outgoing' = 'achievers_meet',
    @Query('format') format: 'excel' | 'pdf' = 'pdf',
    @Query('academicYear') academicYear = '2026-27',
    @Query('category') category?: string,
    @Query('level') level?: string,
  ) {
    const file = await this.achieversService.exportList(actor, {
      listType,
      format,
      academicYear,
      category,
      level,
    });
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.buffer);
  }
}
