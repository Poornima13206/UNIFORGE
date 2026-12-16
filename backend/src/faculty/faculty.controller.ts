import { Body, Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators/auth.decorators';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { FacultyService, NotifyProcteesDto } from './faculty.service';

@Controller('faculty')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('faculty')
export class FacultyController {
  constructor(private readonly facultyService: FacultyService) {}

  @Get('dashboard')
  getDashboard(@CurrentUser() user: AuthUser) {
    return this.facultyService.getDashboard(user.userId);
  }

  @Post('proctees/notify')
  @HttpCode(HttpStatus.OK)
  notifyProctees(@CurrentUser() user: AuthUser, @Body() dto: NotifyProcteesDto) {
    return this.facultyService.notifyProctees(user.userId, dto);
  }
}
