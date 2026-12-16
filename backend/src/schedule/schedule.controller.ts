import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@scms/shared';
import { CurrentUser, RequestUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import {
  CreateScheduleSessionDto,
  UpdateScheduleSessionDto,
} from './dto/schedule-session.dto';
import { ScheduleService } from './schedule.service';

const SCHEDULE_MANAGE_ROLES = [
  UserRole.SUPER_ADMIN,
  UserRole.CLUB_ADMIN,
];

@ApiTags('Schedule')
@Controller('schedule')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiCookieAuth('access_token')
export class ScheduleController {
  constructor(private readonly scheduleService: ScheduleService) {}

  @Get('dashboard-stats')
  @Roles(...SCHEDULE_MANAGE_ROLES)
  @ApiOperation({ summary: 'Thống kê tổng quan Dashboard cho Chủ nhiệm CLB / Admin' })
  async getDashboardStats() {
    return this.scheduleService.getClubAdminDashboardStats();
  }

  @Get('club-teachers')
  @Roles(...SCHEDULE_MANAGE_ROLES)
  @ApiOperation({ summary: 'Danh sách giáo viên phụ trách từng CLB' })
  async getClubTeachers() {
    return this.scheduleService.getClubTeachers();
  }

  @Post('club-teachers')
  @Roles(...SCHEDULE_MANAGE_ROLES)
  @ApiOperation({ summary: 'Phân công giáo viên phụ trách CLB' })
  async assignClubTeacher(
    @Body() body: { clubId: string; teacherId: string; isLead?: boolean },
  ) {
    return this.scheduleService.assignClubTeacher(
      body.clubId,
      body.teacherId,
      Boolean(body.isLead),
    );
  }

  @Delete('club-teachers/:id')
  @Roles(...SCHEDULE_MANAGE_ROLES)
  @ApiOperation({ summary: 'Gỡ phân công giáo viên khỏi CLB' })
  async removeClubTeacher(@Param('id') id: string) {
    return this.scheduleService.removeClubTeacher(id);
  }

  @Get('club-reports')
  @Roles(...SCHEDULE_MANAGE_ROLES)
  @ApiOperation({ summary: 'Báo cáo tổng hợp theo từng CLB' })
  async getClubReports() {
    return this.scheduleService.getClubReports();
  }

  @Get('media-posts')
  @Roles(...SCHEDULE_MANAGE_ROLES)
  @ApiOperation({ summary: 'Danh sách bài truyền thông hoạt động CLB' })
  async getMediaPosts() {
    return this.scheduleService.getMediaPosts();
  }

  @Post('media-posts')
  @Roles(...SCHEDULE_MANAGE_ROLES)
  @ApiOperation({ summary: 'Đăng bài truyền thông hoạt động mới' })
  async createMediaPost(
    @CurrentUser() user: RequestUser,
    @Body()
    body: { title: string; content: string; clubId?: string; imageUrl?: string },
  ) {
    return this.scheduleService.createMediaPost(user, body);
  }

  @Get('week')
  @ApiOperation({ summary: 'Lấy lịch hoạt động theo tuần (Thứ 2 đến Chủ nhật)' })
  async getWeek(
    @CurrentUser() user: RequestUser,
    @Query('weekStart') weekStart?: string,
    @Query('clubId') clubId?: string,
  ) {
    return this.scheduleService.getWeeklySchedule(weekStart, clubId, user);
  }

  @Get('month')
  @ApiOperation({ summary: 'Lấy lịch hoạt động theo tháng (YYYY-MM)' })
  async getMonth(
    @CurrentUser() user: RequestUser,
    @Query('month') month?: string,
    @Query('clubId') clubId?: string,
  ) {
    return this.scheduleService.getMonthlySchedule(month, clubId, user);
  }

  @Post('sessions')
  @Roles(...SCHEDULE_MANAGE_ROLES)
  @ApiOperation({ summary: 'Tạo buổi học / sự kiện mới trên lịch' })
  async createSession(@Body() dto: CreateScheduleSessionDto) {
    const session = await this.scheduleService.createSession(dto);
    return { session };
  }

  @Patch('sessions/:id')
  @Roles(...SCHEDULE_MANAGE_ROLES)
  @ApiOperation({ summary: 'Cập nhật thông tin buổi học / sự kiện' })
  async updateSession(
    @Param('id') id: string,
    @Body() dto: UpdateScheduleSessionDto,
  ) {
    const session = await this.scheduleService.updateSession(id, dto);
    return { session };
  }

  @Delete('sessions/:id')
  @Roles(...SCHEDULE_MANAGE_ROLES)
  @ApiOperation({ summary: 'Xóa buổi học khỏi lịch' })
  async deleteSession(@Param('id') id: string) {
    return this.scheduleService.deleteSession(id);
  }

  @Get('clubs/directory')
  @ApiOperation({ summary: 'Lấy danh sách CLB kèm thống kê tổng quan' })
  async getClubDirectory(@CurrentUser() user: RequestUser) {
    return this.scheduleService.getClubDirectory(user);
  }

  @Get('clubs/:id/detail')
  @ApiOperation({ summary: 'Lấy chi tiết CLB theo từng tab quản lý' })
  async getClubDetail(@Param('id') id: string) {
    return this.scheduleService.getClubDetail(id);
  }

  @Get('absence-alerts')
  @Roles(UserRole.SUPER_ADMIN, UserRole.CLUB_ADMIN, UserRole.HOMEROOM_TEACHER)
  @ApiOperation({ summary: 'Theo dõi vắng học & cảnh báo sớm theo CLB' })
  async getAbsenceAlerts(
    @Query('severity') severity?: string,
    @Query('status') status?: string,
    @Query('clubId') clubId?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.scheduleService.getAbsenceEarlyWarnings({
      severity,
      status,
      clubId,
      search,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  @Post('absence-alerts/resolve')
  @Roles(UserRole.SUPER_ADMIN, UserRole.CLUB_ADMIN, UserRole.HOMEROOM_TEACHER)
  @ApiOperation({ summary: 'Cập nhật trạng thái & ghi chú xử lý cảnh báo vắng học' })
  async resolveAbsenceAlert(
    @Body()
    body: {
      alertId?: string | null;
      studentId: string;
      clubId: string;
      status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
      resolvedNote?: string;
      severity?: 'CRITICAL' | 'WARNING' | 'WATCH';
      consecutiveAbsences?: number;
      totalUnexcused?: number;
    },
  ) {
    return this.scheduleService.resolveAbsenceWarning(body);
  }
}

