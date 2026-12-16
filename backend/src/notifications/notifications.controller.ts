import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Sse,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { TransportHandoverStatus, UserRole } from '@scms/shared';
import { Observable } from 'rxjs';
import { CurrentUser, RequestUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { SendNotificationDto } from './dto/send-notification.dto';
import { NotificationsService } from './notifications.service';

@ApiTags('Notifications')
@Controller('notifications')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiCookieAuth('access_token')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách thông báo của người dùng hiện tại' })
  async list(@CurrentUser() user: RequestUser) {
    return this.notificationsService.listForUser(user.id);
  }

  @Sse('stream')
  @ApiOperation({ summary: 'Nhận thông báo thời gian thực (SSE)' })
  stream(@CurrentUser() user: RequestUser): Observable<MessageEvent> {
    return this.notificationsService.subscribeForUser(user.id);
  }

  @Post('send')
  @Roles(UserRole.CLUB_ADMIN, UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Chủ nhiệm CLB gửi thông báo tới các vai trò' })
  async send(
    @CurrentUser() user: RequestUser,
    @Body() dto: SendNotificationDto,
  ) {
    return this.notificationsService.sendNotification(user, dto);
  }

  @Patch('read-all')
  @ApiOperation({ summary: 'Đánh dấu tất cả thông báo là đã đọc' })
  async markAllRead(@CurrentUser() user: RequestUser) {
    return this.notificationsService.markAllAsRead(user.id);
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Đánh dấu một thông báo là đã đọc' })
  async markRead(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
  ) {
    const item = await this.notificationsService.markAsRead(user.id, id);
    return { item };
  }

  @Get('transport/routes')
  @Roles(
    UserRole.SUPER_ADMIN,
    UserRole.CLUB_ADMIN,
    UserRole.CLUB_TEACHER,
    UserRole.TRANSPORT_STAFF,
    UserRole.HOMEROOM_TEACHER,
  )
  @ApiOperation({ summary: 'Lấy danh sách tuyến xe và học sinh đăng ký' })
  async getTransportRoutes(@Query('date') date?: string) {
    return this.notificationsService.getTransportRoutes(date);
  }

  @Get('transport/routes/:routeId')
  @Roles(
    UserRole.SUPER_ADMIN,
    UserRole.CLUB_ADMIN,
    UserRole.CLUB_TEACHER,
    UserRole.TRANSPORT_STAFF,
    UserRole.HOMEROOM_TEACHER,
  )
  @ApiOperation({ summary: 'Lấy chi tiết tuyến xe theo ngày' })
  async getTransportRouteDetail(
    @Param('routeId') routeId: string,
    @Query('date') date?: string,
  ) {
    return this.notificationsService.getTransportRouteDetail(routeId, date);
  }

  @Patch('transport/routes/:routeId/handover-bulk')
  @Roles(
    UserRole.SUPER_ADMIN,
    UserRole.CLUB_ADMIN,
    UserRole.CLUB_TEACHER,
    UserRole.TRANSPORT_STAFF,
    UserRole.HOMEROOM_TEACHER,
  )
  @ApiOperation({ summary: 'Cập nhật trạng thái bàn giao cho cả tuyến xe' })
  async updateRouteHandoverBulk(
    @CurrentUser() user: RequestUser,
    @Param('routeId') routeId: string,
    @Body()
    body: { date?: string; status: TransportHandoverStatus; note?: string },
  ) {
    return this.notificationsService.updateRouteHandoverBulk(user, routeId, body);
  }

  @Patch('transport/students/:studentId/handover')
  @Roles(
    UserRole.SUPER_ADMIN,
    UserRole.CLUB_ADMIN,
    UserRole.CLUB_TEACHER,
    UserRole.TRANSPORT_STAFF,
    UserRole.HOMEROOM_TEACHER,
  )
  @ApiOperation({ summary: 'Cập nhật trạng thái & ghi chú xe tuyến của học sinh' })
  async updateStudentHandover(
    @CurrentUser() user: RequestUser,
    @Param('studentId') studentId: string,
    @Body()
    body: {
      date?: string;
      status: TransportHandoverStatus;
      note?: string | null;
    },
  ) {
    return this.notificationsService.updateStudentHandover(user, studentId, body);
  }

  @Get('transport/admin-overview')
  @Roles(UserRole.SUPER_ADMIN, UserRole.CLUB_ADMIN)
  @ApiOperation({ summary: 'Tổng quan theo dõi học sinh xe tuyến cho Chủ nhiệm CLB' })
  async getAdminTransportOverview(
    @Query('date') date?: string,
    @Query('routeId') routeId?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.notificationsService.getAdminTransportOverview(date, {
      routeId,
      search,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  @Post('transport/notify-teachers')
  @Roles(UserRole.SUPER_ADMIN, UserRole.CLUB_ADMIN)
  @ApiOperation({ summary: 'Báo giáo viên CLB cho học sinh xe tuyến ra về' })
  async notifyTeachersForTransport(
    @CurrentUser() user: RequestUser,
    @Body() body: { date?: string; studentIds?: string[] },
  ) {
    return this.notificationsService.notifyClubTeachersForTransport(user, body);
  }

  @Post('transport/notify')
  @Roles(UserRole.SUPER_ADMIN, UserRole.CLUB_ADMIN, UserRole.TRANSPORT_STAFF)
  @ApiOperation({ summary: 'Gửi thông báo tuyến xe tới phụ huynh và nhân sự' })
  async notifyTransportRoute(
    @CurrentUser() user: RequestUser,
    @Body()
    body: {
      routeId: string;
      subject: string;
      body: string;
      sendEmailToParents?: boolean;
    },
  ) {
    return this.notificationsService.notifyTransportRoute(user, body);
  }

  @Get('parents/recipients')
  @Roles(
    UserRole.SUPER_ADMIN,
    UserRole.CLUB_ADMIN,
    UserRole.HOMEROOM_TEACHER,
    UserRole.TRANSPORT_STAFF,
  )
  @ApiOperation({ summary: 'Lấy danh sách phụ huynh và học sinh để gửi thông báo' })
  async getParentRecipients() {
    return this.notificationsService.getParentRecipients();
  }

  @Post('parents/send')
  @Roles(
    UserRole.SUPER_ADMIN,
    UserRole.CLUB_ADMIN,
    UserRole.HOMEROOM_TEACHER,
    UserRole.TRANSPORT_STAFF,
  )
  @ApiOperation({ summary: 'Gửi email thông báo tới phụ huynh đã chọn' })
  async sendParentEmails(
    @Body() body: { studentIds: string[]; subject: string; body: string },
  ) {
    return this.notificationsService.sendParentEmails(body);
  }

  @Get('parents/history')
  @Roles(
    UserRole.SUPER_ADMIN,
    UserRole.CLUB_ADMIN,
    UserRole.HOMEROOM_TEACHER,
    UserRole.TRANSPORT_STAFF,
  )
  @ApiOperation({ summary: 'Xem lịch sử gửi thông báo tới phụ huynh' })
  async getParentHistory() {
    return this.notificationsService.getParentNotificationHistory();
  }
}

