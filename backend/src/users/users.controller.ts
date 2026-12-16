import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators/auth.decorators';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import {
  AssignProctorDto,
  BulkUploadCsvDto,
  CreateUserDto,
  UpdateUserDto,
  UpdateUserPermissionsDto,
  UpdateUserStatusDto,
} from './dto/users.dto';
import { UsersService } from './users.service';

@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly auditService: AuditService,
  ) {}

  @Get('departments')
  listDepartments() {
    return this.usersService.listDepartments();
  }

  @Get('faculty')
  listFaculty() {
    return this.usersService.listFaculty();
  }

  @Get('users')
  listUsers(
    @Query('search') search?: string,
    @Query('role') role?: string,
    @Query('status') status?: string,
  ) {
    return this.usersService.listUsers({ search, role, status });
  }

  @Post('users')
  createUser(@Body() dto: CreateUserDto, @CurrentUser() actor: AuthUser) {
    return this.usersService.createUser(dto, actor.userId);
  }

  @Post('users/bulk-upload')
  @UseInterceptors(FileInterceptor('file'))
  bulkUpload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: BulkUploadCsvDto,
    @CurrentUser() actor: AuthUser,
  ) {
    const csvText = file ? file.buffer.toString('utf8') : dto.csv || '';
    return this.usersService.bulkUploadCsv(csvText, actor.userId);
  }

  @Patch('users/:id')
  async updateUser(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() actor: AuthUser,
  ) {
    await this.usersService.updateUser(id, dto, actor.userId);
    return { message: 'User updated' };
  }

  @Patch('users/:id/status')
  async updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserStatusDto,
    @CurrentUser() actor: AuthUser,
  ) {
    await this.usersService.setUserStatus(id, dto.status, actor.userId);
    return { message: `User status set to ${dto.status}` };
  }

  @Patch('users/:id/permissions')
  async updatePermissions(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserPermissionsDto,
    @CurrentUser() actor: AuthUser,
  ) {
    await this.usersService.setUserPermissions(id, dto.permissions, actor.userId);
    return { message: 'User permissions updated', permissions: dto.permissions };
  }

  @Delete('users/:id')
  async softDelete(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUser) {
    await this.usersService.softDeleteUser(id, actor.userId);
    return { message: 'User soft-deleted (blocked)' };
  }

  @Patch('students/:id/proctor')
  async assignProctor(
    @Param('id', ParseUUIDPipe) studentId: string,
    @Body() dto: AssignProctorDto,
    @CurrentUser() actor: AuthUser,
  ) {
    await this.usersService.assignProctor(studentId, dto.proctorId ?? null, actor.userId);
    return { message: 'Proctor updated' };
  }

  @Get('audit-logs')
  auditLogs(
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
    @Query('entity') entity?: string,
  ) {
    const parsedLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
    const parsedOffset = Math.max(Number(offset) || 0, 0);
    return this.auditService.listLogs(parsedLimit, parsedOffset, entity);
  }
}
