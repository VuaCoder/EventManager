import {
  BadRequestException,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  Body,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@scms/shared';
import { Response } from 'express';
import { CurrentUser, RequestUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { AttendanceService } from './attendance.service';
import { MarkAttendanceDto } from './dto/mark-attendance.dto';
import { UnlockRequestDto } from './dto/unlock-request.dto';

const ATTENDANCE_ROLES = [
  UserRole.SUPER_ADMIN,
  UserRole.CLUB_ADMIN,
  UserRole.CLUB_TEACHER,
  UserRole.HOMEROOM_TEACHER,
];

@ApiTags('Attendance')
@Controller('attendance')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiCookieAuth('access_token')
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Get('calendar')
  @Roles(...ATTENDANCE_ROLES)
  @ApiOperation({ summary: 'Lấy dữ liệu lịch các buổi học / CLB theo tháng' })
  async getCalendar(@Query('month') month?: string) {
    return this.attendanceService.getCalendarMonth(month);
  }

  @Get('session')
  @Roles(...ATTENDANCE_ROLES)
  @ApiOperation({ summary: 'Lấy hoặc khởi tạo buổi điểm danh theo ngày và CLB (chỉ Admin được tạo mới)' })
  async getSession(
    @CurrentUser() user: RequestUser,
    @Query('date') date?: string,
    @Query('clubId') clubId?: string,
  ) {
    const isAdmin =
      user.role === UserRole.SUPER_ADMIN || user.role === UserRole.CLUB_ADMIN;
    const session = await this.attendanceService.getOrCreateSessionByDate(
      date,
      clubId,
      isAdmin,
    );
    return { session };
  }

  @Get('sessions/:sessionId')
  @Roles(...ATTENDANCE_ROLES)
  @ApiOperation({ summary: 'Lấy chi tiết buổi điểm danh theo ID buổi học' })
  async getSessionById(@Param('sessionId') sessionId: string) {
    const session = await this.attendanceService.buildSessionDetail(sessionId);
    return { session };
  }

  @Get('template')
  @Roles(...ATTENDANCE_ROLES)
  @ApiOperation({ summary: 'Tải file Excel mẫu danh sách học sinh (.xlsx)' })
  async downloadTemplate(@Res() res: Response) {
    const buffer = await this.attendanceService.buildTemplateWorkbook();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', 'attachment; filename="mau-danh-sach-hoc-sinh.xlsx"');
    res.send(buffer);
  }

  @Get('sessions/:sessionId/export')
  @Roles(...ATTENDANCE_ROLES)
  @ApiOperation({ summary: 'Xuất bảng điểm danh của buổi học ra file Excel (.xlsx)' })
  async exportExcel(@Param('sessionId') sessionId: string, @Res() res: Response) {
    const { buffer, dateStr } = await this.attendanceService.buildExportWorkbook(sessionId);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="diem-danh-${dateStr}.xlsx"`);
    res.send(buffer);
  }

  @Post('sessions/:sessionId/upload')
  @Roles(...ATTENDANCE_ROLES)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  @ApiOperation({ summary: 'Upload danh sách học sinh (.csv / .xlsx) vào buổi điểm danh' })
  async uploadRoster(
    @Param('sessionId') sessionId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: RequestUser,
  ) {
    if (!file) {
      throw new BadRequestException('Vui lòng chọn file .csv hoặc .xlsx để tải lên.');
    }
    const result = await this.attendanceService.uploadRoster(
      sessionId,
      file.buffer,
      file.originalname,
      user,
    );
    return {
      message: `Đã nhập thành công ${result.importedCount} học sinh vào danh sách điểm danh.`,
      ...result,
    };
  }

  @Patch('sessions/:sessionId/records/:studentId')
  @Roles(...ATTENDANCE_ROLES)
  @ApiOperation({ summary: 'Lưu điểm danh hoặc ghi chú học sinh theo thời gian thực' })
  async markSingle(
    @Param('sessionId') sessionId: string,
    @Param('studentId') studentId: string,
    @Body() dto: MarkAttendanceDto,
    @CurrentUser() user: RequestUser,
  ) {
    const record = await this.attendanceService.markSingle(sessionId, studentId, dto, user);
    return { record };
  }

  @Post('sessions/:sessionId/unlock-request')
  @Roles(...ATTENDANCE_ROLES)
  @ApiOperation({ summary: 'Gửi yêu cầu mở khóa buổi điểm danh đã quá 24h (ghi AuditLog)' })
  async requestUnlock(
    @Param('sessionId') sessionId: string,
    @Body() dto: UnlockRequestDto,
    @CurrentUser() user: RequestUser,
  ) {
    const session = await this.attendanceService.requestUnlock(sessionId, dto.reason, user);
    return {
      message: 'Đã gửi yêu cầu mở khóa tới Quản trị viên (SUPER_ADMIN / CLUB_ADMIN).',
      session,
    };
  }

  @Post('sessions/:sessionId/unlock')
  @Roles(UserRole.SUPER_ADMIN, UserRole.CLUB_ADMIN)
  @ApiOperation({ summary: 'SUPER_ADMIN / CLUB_ADMIN mở khóa buổi điểm danh đã quá 24h' })
  async unlockSession(
    @Param('sessionId') sessionId: string,
    @Body() dto: UnlockRequestDto,
    @CurrentUser() user: RequestUser,
  ) {
    const session = await this.attendanceService.unlockSession(sessionId, dto.reason, user);
    return {
      message: 'Đã mở khóa buổi điểm danh thêm 24 giờ và ghi nhận vào AuditLog.',
      session,
    };
  }
}
