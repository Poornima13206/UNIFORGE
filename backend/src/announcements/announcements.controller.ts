import {
  Body,
  Controller,
  Delete,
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
import { IsString, MaxLength, MinLength } from 'class-validator';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators/auth.decorators';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AnnouncementsService } from './announcements.service';
import { CreateAnnouncementDto, UpdateAnnouncementDto } from './dto/announcements.dto';

class FeedCommentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  body!: string;
}

@Controller('announcements')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AnnouncementsController {
  constructor(private readonly announcementsService: AnnouncementsService) {}

  @Get('departments')
  listDepartments() {
    return this.announcementsService.listDepartments();
  }

  @Get()
  listForCurrentUser(@CurrentUser() user: AuthUser) {
    return this.announcementsService.listForUser(user);
  }

  @Post()
  @Roles('faculty', 'admin')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateAnnouncementDto) {
    return this.announcementsService.create(user, dto);
  }

  @Patch(':id')
  @Roles('faculty', 'admin')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateAnnouncementDto,
  ) {
    await this.announcementsService.update(id, user, dto);
    return { message: 'Announcement updated' };
  }

  @Delete(':id')
  @Roles('faculty', 'admin')
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    await this.announcementsService.remove(id, user);
    return { message: 'Announcement removed' };
  }
}

@Controller('feed')
@UseGuards(JwtAuthGuard)
export class FeedController {
  constructor(private readonly announcementsService: AnnouncementsService) {}

  @Get()
  getFeed(
    @CurrentUser() user: AuthUser,
    @Query('filter') filter: 'all' | 'milestones' | 'announcements' = 'all',
  ) {
    return this.announcementsService.getCollegeActivityFeed(user, filter);
  }

  @Post(':id/like')
  @HttpCode(HttpStatus.OK)
  toggleLike(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.announcementsService.toggleFeedLike(id, user.userId);
  }

  @Post(':id/comment')
  addComment(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: FeedCommentDto,
  ) {
    return this.announcementsService.addFeedComment(id, user.userId, dto.body);
  }
}
