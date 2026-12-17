import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators/auth.decorators';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UpdateStudentProfileDto } from './dto/student.dto';
import { StudentService } from './student.service';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class StudentController {
  constructor(private readonly studentService: StudentService) {}

  @Get('student/dashboard')
  @Roles('student')
  getDashboard(@CurrentUser() user: AuthUser) {
    return this.studentService.getDashboardSummary(user.userId);
  }

  @Get('student/profile')
  @Roles('student')
  getOwnProfile(@CurrentUser() user: AuthUser) {
    return this.studentService.getOwnProfile(user.userId);
  }

  @Patch('student/profile')
  @Roles('student')
  async updateOwnProfile(@CurrentUser() user: AuthUser, @Body() dto: UpdateStudentProfileDto) {
    await this.studentService.updateOwnProfile(user.userId, dto);
    return { message: 'Profile updated' };
  }

  @Get('students/:id')
  getPublicProfile(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() viewer: AuthUser) {
    return this.studentService.getPublicProfile(id, viewer.userId);
  }

  @Get('stats/me')
  @Roles('student')
  getOwnStats(
    @CurrentUser() user: AuthUser,
    @Query('range') range: '7d' | '30d' | '90d' | 'all' = '30d',
  ) {
    return this.studentService.getStatsByRange(user.userId, range);
  }

  @Get('stats/students/:id')
  getPeerStats(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('range') range: '7d' | '30d' | '90d' | 'all' = '30d',
  ) {
    return this.studentService.getStatsByRange(id, range);
  }
}
