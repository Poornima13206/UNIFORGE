import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators/auth.decorators';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ConnectionsService } from './connections.service';
import {
  ConnectionRequestDto,
  CreateReportDto,
  ResolveReportDto,
  RespondConnectionDto,
} from './dto/connections.dto';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class ConnectionsController {
  constructor(private readonly connectionsService: ConnectionsService) {}

  @Get('peers')
  @Roles('student')
  searchPeers(
    @CurrentUser() user: AuthUser,
    @Query('search') search?: string,
    @Query('branch') branch?: string,
    @Query('year') year?: string,
    @Query('skills') skills?: string,
  ) {
    return this.connectionsService.searchPeers(user.userId, {
      search,
      branch,
      year: year ? Number(year) : undefined,
      skills,
    });
  }

  @Get('connections')
  @Roles('student')
  listConnections(@CurrentUser() user: AuthUser) {
    return this.connectionsService.listConnections(user.userId);
  }

  @Post('connections/request')
  @Roles('student')
  requestConnection(@CurrentUser() user: AuthUser, @Body() dto: ConnectionRequestDto) {
    return this.connectionsService.sendRequest(user.userId, dto.targetStudentId);
  }

  @Post('connections/:id/respond')
  @HttpCode(HttpStatus.OK)
  @Roles('student')
  respond(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RespondConnectionDto,
  ) {
    return this.connectionsService.respondToRequest(id, user.userId, dto.decision);
  }

  @Post('connections/block/:targetId')
  @HttpCode(HttpStatus.OK)
  @Roles('student')
  async blockStudent(
    @CurrentUser() user: AuthUser,
    @Param('targetId', ParseUUIDPipe) targetId: string,
  ) {
    await this.connectionsService.blockStudent(user.userId, targetId);
    return { message: 'User blocked' };
  }

  @Post('reports')
  @Roles('student')
  report(@CurrentUser() user: AuthUser, @Body() dto: CreateReportDto) {
    return this.connectionsService.submitReport(user.userId, dto);
  }

  @Get('admin/reports')
  @Roles('admin')
  adminListReports(@Query('status') status?: string) {
    return this.connectionsService.listReportsForAdmin(status);
  }

  @Patch('admin/reports/:id')
  @Roles('admin')
  async adminResolveReport(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() admin: AuthUser,
    @Body() dto: ResolveReportDto,
  ) {
    await this.connectionsService.resolveReport(id, admin.userId, dto);
    return { message: `Report ${dto.status}` };
  }
}
