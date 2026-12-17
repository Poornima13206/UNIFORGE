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
  UseGuards,
} from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators/auth.decorators';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import {
  CreateLearningResourceDto,
  CreateProjectRoadmapDto,
  CreateRoadmapItemDto,
  RoadmapService,
  ToggleRoadmapItemDto,
  UpdateLearningResourceDto,
  UpdateProjectRoadmapDto,
} from './roadmap.service';

@Controller('roadmap')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RoadmapController {
  constructor(private readonly roadmapService: RoadmapService) {}

  @Get()
  @Roles('student')
  getMyRoadmap(@CurrentUser() user: AuthUser, @Query('track') track = 'dsa_sde') {
    return this.roadmapService.getStudentRoadmap(user.userId, track);
  }

  @Post('items/:id/toggle')
  @Roles('student')
  toggleItem(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ToggleRoadmapItemDto,
  ) {
    return this.roadmapService.toggleItem(user.userId, id, dto);
  }

  @Post('items')
  @Roles('faculty', 'admin')
  addItem(@Body() dto: CreateRoadmapItemDto) {
    return this.roadmapService.addItem(dto);
  }

  // Learning Resources (Default + Student Custom CRUD)
  @Get('resources')
  @Roles('student')
  listResources(@CurrentUser() user: AuthUser) {
    return this.roadmapService.listResources(user.userId);
  }

  @Post('resources')
  @Roles('student')
  createResource(@CurrentUser() user: AuthUser, @Body() dto: CreateLearningResourceDto) {
    return this.roadmapService.createResource(user.userId, dto);
  }

  @Patch('resources/:id')
  @Roles('student')
  updateResource(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLearningResourceDto,
  ) {
    return this.roadmapService.updateResource(user.userId, id, dto);
  }

  @Delete('resources/:id')
  @Roles('student')
  deleteResource(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.roadmapService.deleteResource(user.userId, id);
  }

  // Project Roadmap Tracker
  @Get('projects')
  @Roles('student')
  listProjects(@CurrentUser() user: AuthUser) {
    return this.roadmapService.listProjects(user.userId);
  }

  @Post('projects')
  @Roles('student')
  createProject(@CurrentUser() user: AuthUser, @Body() dto: CreateProjectRoadmapDto) {
    return this.roadmapService.createProject(user.userId, dto);
  }

  @Patch('projects/:id')
  @Roles('student')
  updateProject(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProjectRoadmapDto,
  ) {
    return this.roadmapService.updateProject(user.userId, id, dto);
  }

  @Delete('projects/:id')
  @Roles('student')
  deleteProject(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.roadmapService.deleteProject(user.userId, id);
  }
}
