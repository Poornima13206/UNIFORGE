import { Controller, Get, Param, ParseUUIDPipe, Patch, Query, UseGuards } from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/auth.decorators';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query('unreadOnly') unreadOnly?: string,
    @Query('type') type?: string,
  ) {
    return this.notificationsService.listForUser(user.userId, unreadOnly === 'true', type);
  }

  @Get('unread-count')
  async unreadCount(@CurrentUser() user: AuthUser) {
    const unreadCount = await this.notificationsService.getUnreadCount(user.userId);
    return { unreadCount };
  }

  @Patch('read-all')
  async markAllRead(@CurrentUser() user: AuthUser) {
    await this.notificationsService.markAllRead(user.userId);
    return { message: 'All notifications marked as read' };
  }

  @Patch(':id/read')
  async markRead(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.notificationsService.markRead(user.userId, id);
    return { message: 'Notification marked as read' };
  }
}
