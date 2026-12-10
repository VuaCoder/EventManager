import {
  Body,
  Controller,
  Get,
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
import { ReportAbsenceDto } from './dto/report-absence.dto';
import { HomeroomService } from './homeroom.service';

const HOMEROOM_ROLES = [
  UserRole.HOMEROOM_TEACHER,
  UserRole.TRANSPORT_STAFF,
  UserRole.MEDIA_STAFF,
  UserRole.CLUB_ADMIN,
  UserRole.SUPER_ADMIN,
];

@ApiTags('Homeroom')
@Controller('homeroom')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...HOMEROOM_ROLES)
@ApiCookieAuth('access_token')
export class HomeroomController {
  constructor(private readonly homeroomService: HomeroomService) {}

  @Get('students')
  @ApiOperation({ summary: 'Danh sách học sinh tham gia CLB của lớp' })
  async getStudents(
    @CurrentUser() user: RequestUser,
    @Query('className') className?: string,
  ) {
    return this.homeroomService.getStudents(user, className);
  }

  @Get('schedule')
  @ApiOperation({ summary: 'Lịch sinh hoạt CLB của học sinh lớp mình theo tuần' })
  async getSchedule(
    @CurrentUser() user: RequestUser,
    @Query('weekStart') weekStart?: string,
    @Query('className') className?: string,
  ) {
    return this.homeroomService.getClassSchedule(user, weekStart, className);
  }

  @Get('absences')
  @ApiOperation({ summary: 'Danh sách buổi học CLB trong ngày để báo vắng trực tiếp' })
  async getAbsences(
    @CurrentUser() user: RequestUser,
    @Query('date') date?: string,
    @Query('className') className?: string,
  ) {
    return this.homeroomService.getAbsenceTargets(user, date, className);
  }

  @Post('report-absence')
  @ApiOperation({ summary: 'GVCN/PCN/GVBT báo vắng trực tiếp cho học sinh' })
  async reportAbsence(
    @CurrentUser() user: RequestUser,
    @Body() dto: ReportAbsenceDto,
  ) {
    return this.homeroomService.reportAbsence(user, dto);
  }
}

