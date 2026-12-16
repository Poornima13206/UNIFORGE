import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators/auth.decorators';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CreateRoadmapItemDto, RoadmapService, ToggleRoadmapItemDto } from './roadmap.service';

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
}
