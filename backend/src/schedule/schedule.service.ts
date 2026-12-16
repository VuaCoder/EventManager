import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Club, Session, UserRole } from '@prisma/client';
import {
  AbsenceWarningRow,
  AbsenceWarningSeverity,
  AttendanceStatusType,
  AttendanceUnlockRequestItem,
  ClubAdminDashboardStats,
  ClubDetailResponse,
  ClubListItem,
  ClubMediaPostItem,
  ClubReportRow,
  ClubTeacherClubGroup,
  ClubTeacherOption,
  DashboardTaskItem,
  MonthlyScheduleResponse,
  ScheduleClubOption,
  ScheduleSessionItem,
  SessionStatusValue,
  SessionTypeValue,
  UserRole as SharedUserRole,
  WeeklyScheduleResponse,
} from '@scms/shared';
import { RequestUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateScheduleSessionDto,
  UpdateScheduleSessionDto,
} from './dto/schedule-session.dto';

@Injectable()
export class ScheduleService {
  constructor(private readonly prisma: PrismaService) {}

  private getVnDateString(date = new Date()): string {
    return new Date(date.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
  }

  private getMondayOfVnWeek(dateStr?: string): string {
    const baseStr = dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
      ? dateStr
      : this.getVnDateString();
    const d = new Date(`${baseStr}T12:00:00.000+07:00`);
    if (Number.isNaN(d.getTime())) {
      throw new BadRequestException('Định dạng ngày không hợp lệ (YYYY-MM-DD).');
    }
    // Shift to VN wall-clock day
    const vnDate = new Date(d.getTime() + 7 * 3600_000);
    const day = vnDate.getUTCDay(); // 0 = Sunday, 1 = Monday, ...
    const diffToMonday = day === 0 ? -6 : 1 - day;
    vnDate.setUTCDate(vnDate.getUTCDate() + diffToMonday);
    return vnDate.toISOString().slice(0, 10);
  }

  private addDays(dateStr: string, days: number): string {
    const d = new Date(`${dateStr}T12:00:00.000Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  }

  private computeIsEditable(session: Session): boolean {
    const dateStr = this.getVnDateString(session.sessionDate);
    const endUtc = new Date(`${dateStr}T23:59:59.999+07:00`);
    const now = new Date();
    if (now <= endUtc) return true;
    if (session.unlockedUntil && session.unlockedUntil > now) return true;
    return false;
  }

  private async getDefaultClubOwner(): Promise<{ name: string | null; email: string | null }> {
    const clubAdmin = await this.prisma.user.findFirst({
      where: { role: UserRole.CLUB_ADMIN, isActive: true },
      orderBy: { createdAt: 'asc' },
      select: { fullName: true, email: true },
    });
    if (clubAdmin) {
      return { name: clubAdmin.fullName, email: clubAdmin.email };
    }
    const superAdmin = await this.prisma.user.findFirst({
      where: { role: UserRole.SUPER_ADMIN, isActive: true },
      orderBy: { createdAt: 'asc' },
      select: { fullName: true, email: true },
    });
    return superAdmin
      ? { name: superAdmin.fullName, email: superAdmin.email }
      : { name: null, email: null };
  }

  private toScheduleItem(
    session: Session & {
      club: Club & {
        enrollments?: { studentId: string }[];
        teachers?: { isLead: boolean; teacher: { fullName: string; email: string } }[];
      };
      attendanceRecords?: { studentId: string }[];
    },
    fallbackOwner: { name: string | null; email: string | null },
    unlockMap: Map<string, AttendanceUnlockRequestItem[]>,
  ): ScheduleSessionItem {
    const uniqueParticipants = new Set<string>();
    session.attendanceRecords?.forEach((r) => uniqueParticipants.add(r.studentId));
    session.club.enrollments?.forEach((e) => uniqueParticipants.add(e.studentId));

    const leadTeacher =
      session.club.teachers?.find((t) => t.isLead)?.teacher ??
      session.club.teachers?.[0]?.teacher;

    return {
      id: session.id,
      clubId: session.clubId,
      clubCode: session.club.code,
      clubName: session.club.name,
      clubDescription: session.club.description ?? null,
      location: session.club.location ?? null,
      ownerName: leadTeacher?.fullName ?? fallbackOwner.name,
      ownerEmail: leadTeacher?.email ?? fallbackOwner.email,
      participantCount: uniqueParticipants.size,
      isEditable: this.computeIsEditable(session),
      date: this.getVnDateString(session.sessionDate),
      startTime: session.startTime,
      endTime: session.endTime,
      type: session.type,
      status: session.status,
      topic: session.topic ?? null,
      notes: session.notes ?? null,
      unlockRequests: unlockMap.get(session.id) || [],
    };
  }

  private async getUnlockRequestMap(
    sessionIds: string[],
  ): Promise<Map<string, AttendanceUnlockRequestItem[]>> {
    const map = new Map<string, AttendanceUnlockRequestItem[]>();
    if (sessionIds.length === 0) return map;

    const logs = await this.prisma.auditLog.findMany({
      where: {
        entityType: 'Session',
        entityId: { in: sessionIds },
        action: 'ATTENDANCE_UNLOCK_REQUESTED',
      },
      orderBy: { createdAt: 'desc' },
    });

    for (const log of logs) {
      if (!log.entityId) continue;
      const meta = (log.metadata || {}) as Record<string, unknown>;
      const item: AttendanceUnlockRequestItem = {
        id: log.id,
        reason: String(meta.reason || ''),
        requestedByName: String(meta.requestedByName || 'Giáo viên'),
        requestedByEmail: String(meta.requestedByEmail || ''),
        requestedByRole: String(meta.requestedByRole || ''),
        createdAt: log.createdAt.toISOString(),
      };
      const list = map.get(log.entityId);
      if (list) list.push(item);
      else map.set(log.entityId, [item]);
    }
    return map;
  }

  private validateTimeRange(startTime: string, endTime: string) {
    if (startTime >= endTime) {
      throw new BadRequestException('Giờ kết thúc phải sau giờ bắt đầu.');
    }
  }

  private async resolveAllowedClubIds(
    user?: RequestUser,
  ): Promise<string[] | null> {
    if (!user || user.role !== UserRole.CLUB_TEACHER) {
      return null;
    }
    const assignments = await this.prisma.clubTeacher.findMany({
      where: { teacherId: user.id },
      select: { clubId: true },
    });
    if (assignments.length === 0) {
      return null;
    }
    return assignments.map((a) => a.clubId);
  }

  async getWeeklySchedule(
    weekStartParam?: string,
    clubId?: string,
    user?: RequestUser,
  ): Promise<WeeklyScheduleResponse> {
    if (weekStartParam && !/^\d{4}-\d{2}-\d{2}$/.test(weekStartParam)) {
      throw new BadRequestException('weekStart phải theo định dạng YYYY-MM-DD.');
    }

    const weekStart = this.getMondayOfVnWeek(weekStartParam);
    const weekEnd = this.addDays(weekStart, 6);

    const startUtc = new Date(`${weekStart}T00:00:00.000+07:00`);
    const endUtc = new Date(`${weekEnd}T23:59:59.999+07:00`);
    const allowedClubIds = await this.resolveAllowedClubIds(user);

    const clubFilter = allowedClubIds
      ? { id: { in: allowedClubIds } }
      : {};
    const sessionClubFilter = allowedClubIds
      ? { clubId: { in: allowedClubIds } }
      : clubId
        ? { clubId }
        : {};

    const [clubsRaw, sessionsRaw, fallbackOwner] = await Promise.all([
      this.prisma.club.findMany({
        where: { isActive: true, ...clubFilter },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          code: true,
          name: true,
          location: true,
        },
      }),
      this.prisma.session.findMany({
        where: {
          sessionDate: { gte: startUtc, lte: endUtc },
          ...sessionClubFilter,
        },
        include: {
          club: {
            include: {
              enrollments: {
                where: { isActive: true },
                select: { studentId: true },
              },
              teachers: {
                include: {
                  teacher: { select: { fullName: true, email: true } },
                },
              },
            },
          },
          attendanceRecords: {
            select: { studentId: true },
          },
        },
        orderBy: [{ sessionDate: 'asc' }, { startTime: 'asc' }],
      }),
      this.getDefaultClubOwner(),
    ]);

    const unlockMap = await this.getUnlockRequestMap(sessionsRaw.map((s) => s.id));

    const clubs: ScheduleClubOption[] = clubsRaw.map((c) => ({
      id: c.id,
      code: c.code,
      name: c.name,
      location: c.location ?? null,
    }));

    return {
      weekStart,
      weekEnd,
      clubs,
      sessions: sessionsRaw
        .map((s) => this.toScheduleItem(s, fallbackOwner, unlockMap))
        .filter((item) => item.participantCount > 0),
    };
  }

  async getMonthlySchedule(
    monthParam?: string,
    clubId?: string,
    user?: RequestUser,
  ): Promise<MonthlyScheduleResponse> {
    const currentMonth = this.getVnDateString().slice(0, 7);
    const month = monthParam || currentMonth;
    if (!/^\d{4}-\d{2}$/.test(month)) {
      throw new BadRequestException('month phải theo định dạng YYYY-MM.');
    }

    const [yearStr, monthStr] = month.split('-');
    const year = Number(yearStr);
    const mon = Number(monthStr);
    const monthStart = `${month}-01`;
    const lastDay = new Date(Date.UTC(year, mon, 0)).getUTCDate();
    const monthEnd = `${month}-${String(lastDay).padStart(2, '0')}`;

    const startUtc = new Date(`${monthStart}T00:00:00.000+07:00`);
    const endUtc = new Date(`${monthEnd}T23:59:59.999+07:00`);
    const allowedClubIds = await this.resolveAllowedClubIds(user);

    const clubFilter = allowedClubIds
      ? { id: { in: allowedClubIds } }
      : {};
    const sessionClubFilter = allowedClubIds
      ? { clubId: { in: allowedClubIds } }
      : clubId
        ? { clubId }
        : {};

    const [clubsRaw, sessionsRaw, fallbackOwner] = await Promise.all([
      this.prisma.club.findMany({
        where: { isActive: true, ...clubFilter },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          code: true,
          name: true,
          location: true,
        },
      }),
      this.prisma.session.findMany({
        where: {
          sessionDate: { gte: startUtc, lte: endUtc },
          ...sessionClubFilter,
        },
        include: {
          club: {
            include: {
              enrollments: {
                where: { isActive: true },
                select: { studentId: true },
              },
              teachers: {
                include: {
                  teacher: { select: { fullName: true, email: true } },
                },
              },
            },
          },
          attendanceRecords: {
            select: { studentId: true },
          },
        },
        orderBy: [{ sessionDate: 'asc' }, { startTime: 'asc' }],
      }),
      this.getDefaultClubOwner(),
    ]);

    const unlockMap = await this.getUnlockRequestMap(sessionsRaw.map((s) => s.id));

    return {
      month,
      monthStart,
      monthEnd,
      clubs: clubsRaw.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        location: c.location ?? null,
      })),
      sessions: sessionsRaw
        .map((s) => this.toScheduleItem(s, fallbackOwner, unlockMap))
        .filter((item) => item.participantCount > 0),
    };
  }

  async createSession(dto: CreateScheduleSessionDto): Promise<ScheduleSessionItem> {
    const todayVn = this.getVnDateString();
    if (dto.date < todayVn) {
      throw new BadRequestException('Không thể tạo lịch mới cho ngày trong quá khứ.');
    }
    this.validateTimeRange(dto.startTime, dto.endTime);

    const club = await this.prisma.club.findUnique({
      where: { id: dto.clubId },
    });
    if (!club) {
      throw new NotFoundException('Không tìm thấy câu lạc bộ.');
    }

    const [created, fallbackOwner] = await Promise.all([
      this.prisma.session.create({
        data: {
          clubId: dto.clubId,
          sessionDate: new Date(`${dto.date}T12:00:00.000+07:00`),
          startTime: dto.startTime,
          endTime: dto.endTime,
          type: dto.type ?? 'REGULAR',
          status: 'SCHEDULED',
          topic: dto.topic?.trim() || null,
          notes: dto.notes?.trim() || null,
        },
        include: {
          club: {
            include: {
              enrollments: {
                where: { isActive: true },
                select: { studentId: true },
              },
              teachers: {
                include: {
                  teacher: { select: { fullName: true, email: true } },
                },
              },
            },
          },
          attendanceRecords: {
            select: { studentId: true },
          },
        },
      }),
      this.getDefaultClubOwner(),
    ]);

    return this.toScheduleItem(created, fallbackOwner, new Map());
  }

  async updateSession(
    id: string,
    dto: UpdateScheduleSessionDto,
  ): Promise<ScheduleSessionItem> {
    const existing = await this.prisma.session.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy buổi học.');
    }

    if (dto.clubId) {
      const club = await this.prisma.club.findUnique({ where: { id: dto.clubId } });
      if (!club) {
        throw new NotFoundException('Không tìm thấy câu lạc bộ.');
      }
    }

    const nextStart = dto.startTime ?? existing.startTime;
    const nextEnd = dto.endTime ?? existing.endTime;
    this.validateTimeRange(nextStart, nextEnd);

    const [updated, fallbackOwner] = await Promise.all([
      this.prisma.session.update({
        where: { id },
        data: {
          ...(dto.clubId ? { clubId: dto.clubId } : {}),
          ...(dto.date ? { sessionDate: new Date(`${dto.date}T12:00:00.000+07:00`) } : {}),
          ...(dto.startTime ? { startTime: dto.startTime } : {}),
          ...(dto.endTime ? { endTime: dto.endTime } : {}),
          ...(dto.type ? { type: dto.type } : {}),
          ...(dto.status ? { status: dto.status } : {}),
          ...(dto.topic !== undefined ? { topic: dto.topic.trim() || null } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes.trim() || null } : {}),
        },
        include: {
          club: {
            include: {
              enrollments: {
                where: { isActive: true },
                select: { studentId: true },
              },
              teachers: {
                include: {
                  teacher: { select: { fullName: true, email: true } },
                },
              },
            },
          },
          attendanceRecords: {
            select: { studentId: true },
          },
        },
      }),
      this.getDefaultClubOwner(),
    ]);

    const unlockMap = await this.getUnlockRequestMap([updated.id]);
    return this.toScheduleItem(updated, fallbackOwner, unlockMap);
  }

  async deleteSession(id: string): Promise<{ deleted: true }> {
    const existing = await this.prisma.session.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy buổi học.');
    }
    await this.prisma.session.delete({ where: { id } });
    return { deleted: true };
  }

  async getClubAdminDashboardStats(): Promise<ClubAdminDashboardStats> {
    const [
      activeClubs,
      distinctEnrollments,
      totalSessionsCount,
      pendingMakeupCount,
      busStudentsCount,
      attendanceGrouped,
      absentByStudent,
    ] = await Promise.all([
      this.prisma.club.findMany({
        where: { isActive: true },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          code: true,
          name: true,
          _count: {
            select: {
              enrollments: { where: { isActive: true } },
              sessions: true,
            },
          },
        },
      }),
      this.prisma.clubEnrollment.findMany({
        where: { isActive: true },
        distinct: ['studentId'],
        select: { studentId: true },
      }),
      this.prisma.session.count(),
      this.prisma.session.count({
        where: {
          OR: [
            { type: 'MAKEUP', status: 'SCHEDULED' },
            { type: 'REGULAR', status: 'CANCELLED' },
          ],
        },
      }),
      this.prisma.student.count({
        where: {
          isActive: true,
          defaultRouteId: { not: null },
          enrollments: { some: { isActive: true } },
        },
      }),
      this.prisma.attendanceRecord.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      this.prisma.attendanceRecord.groupBy({
        by: ['studentId'],
        where: {
          status: { in: ['ABSENT_EXCUSED', 'ABSENT_UNEXCUSED'] },
        },
        _count: { _all: true },
      }),
    ]);

    const breakdown = {
      PRESENT: 0,
      LATE: 0,
      ABSENT_EXCUSED: 0,
      ABSENT_UNEXCUSED: 0,
    };
    for (const row of attendanceGrouped) {
      breakdown[row.status] = row._count._all;
    }

    const totalAttendance =
      breakdown.PRESENT +
      breakdown.LATE +
      breakdown.ABSENT_EXCUSED +
      breakdown.ABSENT_UNEXCUSED;

    const avgAttendanceRate =
      totalAttendance > 0
        ? Math.round(((breakdown.PRESENT + breakdown.LATE) / totalAttendance) * 1000) /
          10
        : 100;

    const absentTwoPlusCount = absentByStudent.filter(
      (item) => item._count._all >= 2,
    ).length;

    // Build actionable task list sorted by dueDate descending
    const [unlockLogs, openAlerts, makeupSessions, pendingMedia, pendingMakeupRaw] =
      await Promise.all([
        this.prisma.auditLog.findMany({
          where: {
            action: 'ATTENDANCE_UNLOCK_REQUESTED',
            entityType: 'Session',
          },
          orderBy: { createdAt: 'desc' },
          take: 15,
        }),
        this.prisma.absenceAlert.findMany({
          where: { status: 'OPEN' },
          include: { student: { select: { fullName: true, className: true } } },
          orderBy: { createdAt: 'desc' },
          take: 15,
        }),
        this.prisma.session.findMany({
          where: {
            OR: [
              { type: 'MAKEUP', status: 'SCHEDULED' },
              { type: 'REGULAR', status: 'CANCELLED' },
            ],
          },
          include: { club: { select: { name: true } } },
          orderBy: { sessionDate: 'desc' },
          take: 15,
        }),
        this.prisma.mediaPost.findMany({
          where: { status: 'PENDING_APPROVAL' },
          include: { club: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
          take: 15,
        }),
        this.prisma.session.findMany({
          where: {
            OR: [
              { type: 'REGULAR', status: 'CANCELLED' },
              { type: 'MAKEUP', status: 'SCHEDULED', sessionDate: { gte: new Date() } },
            ],
          },
          include: {
            club: {
              select: {
                id: true,
                code: true,
                name: true,
                location: true,
                teachers: {
                  include: { teacher: { select: { fullName: true } } },
                  orderBy: [{ isLead: 'desc' }, { createdAt: 'asc' }],
                  take: 1,
                },
              },
            },
          },
          orderBy: { sessionDate: 'desc' },
          take: 20,
        }),
      ]);

    const tasks: DashboardTaskItem[] = [];

    for (const log of unlockLogs) {
      const meta = (log.metadata || {}) as Record<string, unknown>;
      tasks.push({
        id: `unlock-${log.id}`,
        title: `Duyệt mở khóa điểm danh`,
        subtitle: `${String(meta.requestedByName || 'Giáo viên')}: ${String(meta.reason || 'Xin mở lại điểm danh')}`,
        dueDate: log.createdAt.toISOString(),
        priority: 'HIGH',
        href: '/schedule',
      });
    }

    for (const alert of openAlerts) {
      tasks.push({
        id: `alert-${alert.id}`,
        title: `Cảnh báo vắng: ${alert.student.fullName} (${alert.student.className})`,
        subtitle: alert.reason,
        dueDate: alert.createdAt.toISOString(),
        priority: alert.severity === 'CRITICAL' ? 'HIGH' : 'MEDIUM',
        href: '/club-admin/reports',
      });
    }

    for (const s of makeupSessions) {
      tasks.push({
        id: `makeup-${s.id}`,
        title:
          s.status === 'CANCELLED'
            ? `Cần xếp lịch học bù: ${s.club.name}`
            : `Buổi học bù sắp tới: ${s.club.name}`,
        subtitle: `Ngày ${this.getVnDateString(s.sessionDate)} (${s.startTime} – ${s.endTime})`,
        dueDate: s.sessionDate.toISOString(),
        priority: 'MEDIUM',
        href: '/schedule',
      });
    }

    for (const post of pendingMedia) {
      tasks.push({
        id: `media-${post.id}`,
        title: `Duyệt bài truyền thông: ${post.title}`,
        subtitle: post.club?.name || 'Hoạt động CLB',
        dueDate: post.createdAt.toISOString(),
        priority: 'LOW',
        href: '/club-admin/media',
      });
    }

    tasks.sort(
      (a, b) => new Date(b.dueDate).getTime() - new Date(a.dueDate).getTime(),
    );

    return {
      activeClubsCount: activeClubs.length,
      totalStudentsCount: distinctEnrollments.length,
      totalSessionsCount,
      pendingMakeupCount,
      busStudentsCount,
      avgAttendanceRate,
      absentTwoPlusCount,
      attendanceBreakdown: breakdown,
      clubStats: activeClubs.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        studentCount: c._count.enrollments,
        sessionCount: c._count.sessions,
      })),
      pendingMakeupSessions: pendingMakeupRaw.map((s) => ({
        id: s.id,
        clubId: s.club.id,
        clubCode: s.club.code,
        clubName: s.club.name,
        date: s.sessionDate.toISOString().split('T')[0],
        startTime: s.startTime,
        endTime: s.endTime,
        location: s.club.location || 'Phòng học CLB',
        teacherName: s.club.teachers[0]?.teacher?.fullName ?? null,
        reason:
          s.notes ||
          (s.status === 'CANCELLED'
            ? 'Buổi học bị hủy / nghỉ học (chưa xếp học bù)'
            : s.topic || 'Buổi học bù đã lên lịch'),
      })),
      tasks,
    };
  }

  async getClubTeachers(): Promise<{
    clubs: ClubTeacherClubGroup[];
    availableTeachers: ClubTeacherOption[];
  }> {
    const [clubsRaw, teachersRaw] = await Promise.all([
      this.prisma.club.findMany({
        where: { isActive: true },
        orderBy: { name: 'asc' },
        include: {
          teachers: {
            include: {
              teacher: {
                select: { id: true, fullName: true, email: true },
              },
            },
            orderBy: [{ isLead: 'desc' }, { createdAt: 'asc' }],
          },
        },
      }),
      this.prisma.user.findMany({
        where: {
          isActive: true,
          role: { in: [UserRole.CLUB_TEACHER, UserRole.CLUB_ADMIN] },
        },
        orderBy: { fullName: 'asc' },
        select: { id: true, fullName: true, email: true, role: true },
      }),
    ]);

    return {
      clubs: clubsRaw.map((c) => ({
        clubId: c.id,
        clubCode: c.code,
        clubName: c.name,
        location: c.location ?? null,
        teachers: c.teachers.map((t) => ({
          assignmentId: t.id,
          teacherId: t.teacherId,
          fullName: t.teacher.fullName,
          email: t.teacher.email,
          isLead: t.isLead,
        })),
      })),
      availableTeachers: teachersRaw.map((u) => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        role: u.role as SharedUserRole,
      })),
    };
  }

  async assignClubTeacher(
    clubId: string,
    teacherId: string,
    isLead = false,
  ): Promise<{ assigned: true }> {
    const [club, teacher] = await Promise.all([
      this.prisma.club.findUnique({ where: { id: clubId } }),
      this.prisma.user.findUnique({ where: { id: teacherId } }),
    ]);
    if (!club) throw new NotFoundException('Không tìm thấy câu lạc bộ.');
    if (!teacher) throw new NotFoundException('Không tìm thấy giáo viên.');

    await this.prisma.clubTeacher.upsert({
      where: { clubId_teacherId: { clubId, teacherId } },
      update: { isLead },
      create: { clubId, teacherId, isLead },
    });
    return { assigned: true };
  }

  async removeClubTeacher(assignmentId: string): Promise<{ deleted: true }> {
    const existing = await this.prisma.clubTeacher.findUnique({
      where: { id: assignmentId },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy phân công.');
    }
    await this.prisma.clubTeacher.delete({ where: { id: assignmentId } });
    return { deleted: true };
  }

  async getClubReports(): Promise<{ rows: ClubReportRow[] }> {
    const now = new Date();
    const clubs = await this.prisma.club.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      include: {
        enrollments: {
          where: { isActive: true },
          select: { id: true },
        },
        sessions: {
          select: {
            id: true,
            status: true,
            sessionDate: true,
            attendanceRecords: {
              select: { status: true },
            },
          },
        },
      },
    });

    const rows: ClubReportRow[] = clubs.map((club) => {
      const sessionCount = club.sessions.length;
      const completedCount = club.sessions.filter(
        (s) => s.status === 'COMPLETED' || s.sessionDate < now,
      ).length;

      let totalRecs = 0;
      let presentOrLate = 0;
      for (const s of club.sessions) {
        for (const r of s.attendanceRecords) {
          totalRecs += 1;
          if (r.status === 'PRESENT' || r.status === 'LATE') {
            presentOrLate += 1;
          }
        }
      }

      const attendanceRate =
        totalRecs > 0 ? Math.round((presentOrLate / totalRecs) * 1000) / 10 : 100;

      return {
        clubId: club.id,
        code: club.code,
        name: club.name,
        memberCount: club.enrollments.length,
        sessionCount,
        completedCount,
        attendanceRate,
      };
    });

    return { rows };
  }

  async getMediaPosts(): Promise<{
    posts: ClubMediaPostItem[];
    clubs: ScheduleClubOption[];
  }> {
    const [postsRaw, clubsRaw] = await Promise.all([
      this.prisma.mediaPost.findMany({
        include: {
          club: { select: { name: true } },
          author: { select: { fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      this.prisma.club.findMany({
        where: { isActive: true },
        orderBy: { name: 'asc' },
        select: { id: true, code: true, name: true, location: true },
      }),
    ]);

    return {
      posts: postsRaw.map((p) => ({
        id: p.id,
        title: p.title,
        content: p.content,
        imageUrl: p.imageUrl ?? null,
        status: p.status,
        clubId: p.clubId ?? null,
        clubName: p.club?.name ?? null,
        authorName: p.author.fullName,
        publishedAt: p.publishedAt ? p.publishedAt.toISOString() : null,
        createdAt: p.createdAt.toISOString(),
      })),
      clubs: clubsRaw.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        location: c.location ?? null,
      })),
    };
  }

  async createMediaPost(
    user: RequestUser,
    body: {
      title: string;
      content: string;
      clubId?: string;
      imageUrl?: string;
    },
  ): Promise<{ id: string }> {
    if (!body.title?.trim() || !body.content?.trim()) {
      throw new BadRequestException('Vui lòng nhập đầy đủ tiêu đề và nội dung.');
    }
    const created = await this.prisma.mediaPost.create({
      data: {
        title: body.title.trim(),
        content: body.content.trim(),
        clubId: body.clubId || null,
        imageUrl: body.imageUrl?.trim() || null,
        status: 'PUBLISHED',
        authorId: user.id,
        approverId: user.id,
        approvedAt: new Date(),
        publishedAt: new Date(),
      },
    });
    return { id: created.id };
  }

  async getClubDirectory(user: RequestUser): Promise<{ clubs: ClubListItem[] }> {
    const where: { isActive?: boolean; teachers?: { some: { teacherId: string } } } = {};
    if (user.role === UserRole.CLUB_TEACHER) {
      where.teachers = { some: { teacherId: user.id } };
    }

    const clubs = await this.prisma.club.findMany({
      where,
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      include: {
        teachers: {
          include: {
            teacher: { select: { id: true, fullName: true } },
          },
        },
        _count: {
          select: {
            enrollments: { where: { isActive: true } },
            sessions: true,
          },
        },
        sessions: {
          select: {
            attendanceRecords: { select: { status: true } },
          },
        },
      },
    });

    const items: ClubListItem[] = clubs.map((club) => {
      let totalRecords = 0;
      let presentOrLate = 0;
      for (const s of club.sessions) {
        for (const r of s.attendanceRecords) {
          totalRecords += 1;
          if (r.status === 'PRESENT' || r.status === 'LATE') {
            presentOrLate += 1;
          }
        }
      }
      const lead = club.teachers.find((t) => t.isLead) || club.teachers[0];

      return {
        id: club.id,
        code: club.code,
        name: club.name,
        description: club.description,
        scheduleRule: club.scheduleRule,
        location: club.location,
        maxCapacity: club.maxCapacity,
        isActive: club.isActive,
        studentCount: club._count.enrollments,
        teacherCount: club.teachers.length,
        sessionCount: club._count.sessions,
        attendanceRate:
          totalRecords > 0 ? Math.round((presentOrLate / totalRecords) * 100) : 0,
        leadTeacherName: lead?.teacher.fullName || null,
      };
    });

    return { clubs: items };
  }

  async getClubDetail(id: string): Promise<ClubDetailResponse> {
    const club = await this.prisma.club.findUnique({
      where: { id },
      include: {
        teachers: {
          orderBy: [{ isLead: 'desc' }, { createdAt: 'asc' }],
          include: {
            teacher: {
              select: { id: true, fullName: true, email: true, role: true },
            },
          },
        },
        enrollments: {
          where: { isActive: true },
          orderBy: { student: { fullName: 'asc' } },
          include: {
            student: {
              select: {
                id: true,
                mshs: true,
                fullName: true,
                className: true,
                parentName: true,
                parentPhone: true,
                parentEmail: true,
              },
            },
          },
        },
        sessions: {
          orderBy: [{ sessionDate: 'desc' }, { startTime: 'desc' }],
          include: {
            attendanceRecords: {
              orderBy: { student: { fullName: 'asc' } },
              include: {
                student: {
                  select: {
                    id: true,
                    mshs: true,
                    fullName: true,
                    className: true,
                  },
                },
              },
            },
          },
        },
        mediaPosts: {
          orderBy: { createdAt: 'desc' },
          include: {
            author: { select: { fullName: true } },
          },
        },
      },
    });

    if (!club) {
      throw new NotFoundException('Không tìm thấy câu lạc bộ.');
    }

    let presentCount = 0;
    let lateCount = 0;
    let absentExcusedCount = 0;
    let absentUnexcusedCount = 0;
    let completedSessions = 0;

    const sessionItems: ClubDetailResponse['sessions'] = [];
    const attendanceRecords: ClubDetailResponse['attendanceRecords'] = [];

    for (const s of club.sessions) {
      if (s.status === 'COMPLETED') completedSessions += 1;
      const dateStr = new Date(s.sessionDate.getTime() + 7 * 3600_000)
        .toISOString()
        .slice(0, 10);

      let sPresent = 0;
      let sAbsent = 0;

      for (const r of s.attendanceRecords) {
        if (r.status === 'PRESENT') {
          presentCount += 1;
          sPresent += 1;
        } else if (r.status === 'LATE') {
          lateCount += 1;
          sPresent += 1;
        } else if (r.status === 'ABSENT_EXCUSED') {
          absentExcusedCount += 1;
          sAbsent += 1;
        } else if (r.status === 'ABSENT_UNEXCUSED') {
          absentUnexcusedCount += 1;
          sAbsent += 1;
        }

        attendanceRecords.push({
          sessionId: s.id,
          date: dateStr,
          topic: s.topic,
          studentId: r.student.id,
          mshs: r.student.mshs,
          fullName: r.student.fullName,
          className: r.student.className,
          status: r.status as AttendanceStatusType,
          teacherNote: r.teacherNote,
        });
      }

      sessionItems.push({
        id: s.id,
        date: dateStr,
        startTime: s.startTime,
        endTime: s.endTime,
        type: s.type as SessionTypeValue,
        status: s.status as SessionStatusValue,
        topic: s.topic,
        presentCount: sPresent,
        absentCount: sAbsent,
        totalMarked: s.attendanceRecords.length,
      });
    }

    const totalMarked =
      presentCount + lateCount + absentExcusedCount + absentUnexcusedCount;
    const attendanceRate =
      totalMarked > 0
        ? Math.round(((presentCount + lateCount) / totalMarked) * 100)
        : 0;
    const lead = club.teachers.find((t) => t.isLead) || club.teachers[0];

    return {
      club: {
        id: club.id,
        code: club.code,
        name: club.name,
        description: club.description,
        scheduleRule: club.scheduleRule,
        location: club.location,
        maxCapacity: club.maxCapacity,
        isActive: club.isActive,
        studentCount: club.enrollments.length,
        teacherCount: club.teachers.length,
        sessionCount: club.sessions.length,
        attendanceRate,
        leadTeacherName: lead?.teacher.fullName || null,
        teachers: club.teachers.map((t) => ({
          id: t.teacher.id,
          fullName: t.teacher.fullName,
          email: t.teacher.email,
          role: t.teacher.role as SharedUserRole,
          isLead: t.isLead,
        })),
      },
      students: club.enrollments.map((e) => ({
        id: e.student.id,
        mshs: e.student.mshs,
        fullName: e.student.fullName,
        className: e.student.className,
        parentName: e.student.parentName,
        parentPhone: e.student.parentPhone,
        parentEmail: e.student.parentEmail,
        enrolledAt: e.enrolledAt.toISOString(),
      })),
      sessions: sessionItems,
      attendanceRecords,
      mediaPosts: club.mediaPosts.map((p) => ({
        id: p.id,
        title: p.title,
        content: p.content,
        imageUrl: p.imageUrl,
        status: p.status,
        clubId: club.id,
        clubName: club.name,
        authorName: p.author.fullName,
        publishedAt: p.publishedAt ? p.publishedAt.toISOString() : null,
        createdAt: p.createdAt.toISOString(),
      })),
      stats: {
        totalStudents: club.enrollments.length,
        totalSessions: club.sessions.length,
        completedSessions,
        attendanceRate,
        presentCount,
        lateCount,
        absentExcusedCount,
        absentUnexcusedCount,
      },
    };
  }

  async getAbsenceEarlyWarnings(options?: {
    severity?: string;
    status?: string;
    clubId?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  }): Promise<{
    summary: {
      total: number;
      criticalCount: number;
      warningCount: number;
      openCount: number;
    };
    clubs: { id: string; code: string; name: string }[];
    rows: AbsenceWarningRow[];
    pagination: {
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
    };
  }> {
    const [enrollments, records, alerts, clubs] = await Promise.all([
      this.prisma.clubEnrollment.findMany({
        where: { isActive: true, club: { isActive: true }, student: { isActive: true } },
        include: {
          student: {
            select: {
              id: true,
              mshs: true,
              fullName: true,
              className: true,
              parentName: true,
              parentPhone: true,
              parentEmail: true,
            },
          },
          club: {
            select: {
              id: true,
              code: true,
              name: true,
            },
          },
        },
      }),
      this.prisma.attendanceRecord.findMany({
        where: {
          session: { status: { not: 'CANCELLED' } },
        },
        include: {
          session: {
            select: {
              clubId: true,
              sessionDate: true,
              startTime: true,
            },
          },
        },
        orderBy: [
          { session: { sessionDate: 'asc' } },
          { session: { startTime: 'asc' } },
        ],
      }),
      this.prisma.absenceAlert.findMany({
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.club.findMany({
        where: { isActive: true },
        orderBy: { name: 'asc' },
        select: { id: true, code: true, name: true },
      }),
    ]);

    // Group attendance records by studentId:clubId
    const recordMap = new Map<string, typeof records>();
    for (const r of records) {
      const key = `${r.studentId}:${r.session.clubId}`;
      const list = recordMap.get(key) || [];
      list.push(r);
      recordMap.set(key, list);
    }

    // Latest alert per studentId:clubId (or studentId fallback)
    const alertMap = new Map<string, (typeof alerts)[number]>();
    for (const a of alerts) {
      const key = `${a.studentId}:${a.clubId || ''}`;
      if (!alertMap.has(key)) {
        alertMap.set(key, a);
      }
    }

    const allRows: AbsenceWarningRow[] = [];
    let criticalCount = 0;
    let warningCount = 0;
    let openCount = 0;

    for (const enr of enrollments) {
      const key = `${enr.studentId}:${enr.clubId}`;
      const stuRecords = recordMap.get(key) || [];
      const savedAlert =
        alertMap.get(key) || alertMap.get(`${enr.studentId}:`);

      let excusedCount = 0;
      let unexcusedCount = 0;
      for (const r of stuRecords) {
        if (r.status === 'ABSENT_EXCUSED') excusedCount += 1;
        else if (r.status === 'ABSENT_UNEXCUSED') unexcusedCount += 1;
      }

      let consecutiveAbsences = 0;
      for (let i = stuRecords.length - 1; i >= 0; i--) {
        if (
          stuRecords[i].status === 'ABSENT_EXCUSED' ||
          stuRecords[i].status === 'ABSENT_UNEXCUSED'
        ) {
          consecutiveAbsences += 1;
        } else {
          break;
        }
      }

      const totalAbsences = excusedCount + unexcusedCount;
      if (totalAbsences < 2 && !savedAlert) {
        continue;
      }

      let severity: AbsenceWarningSeverity = 'WATCH';
      if (totalAbsences >= 4 || consecutiveAbsences >= 3) {
        severity = 'CRITICAL';
      } else if (totalAbsences >= 3 || consecutiveAbsences >= 2) {
        severity = 'WARNING';
      }

      const status = (savedAlert?.status || 'OPEN') as
        | 'OPEN'
        | 'ACKNOWLEDGED'
        | 'RESOLVED';

      if (severity === 'CRITICAL') criticalCount += 1;
      else if (severity === 'WARNING') warningCount += 1;
      if (status === 'OPEN') openCount += 1;

      allRows.push({
        alertId: savedAlert?.id ?? null,
        studentId: enr.student.id,
        mshs: enr.student.mshs,
        fullName: enr.student.fullName,
        className: enr.student.className,
        parentName: enr.student.parentName,
        parentPhone: enr.student.parentPhone,
        parentEmail: enr.student.parentEmail,
        clubId: enr.club.id,
        clubCode: enr.club.code,
        clubName: enr.club.name,
        validSessionsCount: stuRecords.length,
        excusedCount,
        unexcusedCount,
        consecutiveAbsences,
        totalAbsences,
        severity,
        status,
        resolvedNote: savedAlert?.resolvedNote ?? null,
      });
    }

    const severityRank: Record<AbsenceWarningSeverity, number> = {
      CRITICAL: 0,
      WARNING: 1,
      WATCH: 2,
    };
    allRows.sort((a, b) => {
      if (severityRank[a.severity] !== severityRank[b.severity]) {
        return severityRank[a.severity] - severityRank[b.severity];
      }
      if (b.totalAbsences !== a.totalAbsences) {
        return b.totalAbsences - a.totalAbsences;
      }
      if (b.unexcusedCount !== a.unexcusedCount) {
        return b.unexcusedCount - a.unexcusedCount;
      }
      return a.fullName.localeCompare(b.fullName, 'vi');
    });

    const sevFilter = options?.severity?.trim().toUpperCase();
    const statusFilter = options?.status?.trim().toUpperCase();
    const clubFilter = options?.clubId?.trim();
    const searchQuery = options?.search?.trim().toLowerCase() || '';

    const filtered = allRows.filter((row) => {
      if (sevFilter && sevFilter !== 'ALL' && row.severity !== sevFilter) {
        return false;
      }
      if (statusFilter && statusFilter !== 'ALL' && row.status !== statusFilter) {
        return false;
      }
      if (clubFilter && clubFilter !== 'ALL' && row.clubId !== clubFilter) {
        return false;
      }
      if (searchQuery) {
        const hit =
          row.fullName.toLowerCase().includes(searchQuery) ||
          row.mshs.toLowerCase().includes(searchQuery) ||
          row.className.toLowerCase().includes(searchQuery) ||
          row.clubName.toLowerCase().includes(searchQuery) ||
          (row.parentName || '').toLowerCase().includes(searchQuery) ||
          (row.parentPhone || '').toLowerCase().includes(searchQuery);
        if (!hit) return false;
      }
      return true;
    });

    const pageSize = Math.min(Math.max(Number(options?.pageSize) || 10, 1), 100);
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(Math.max(Number(options?.page) || 1, 1), totalPages);
    const startIndex = (page - 1) * pageSize;

    return {
      summary: {
        total: allRows.length,
        criticalCount,
        warningCount,
        openCount,
      },
      clubs,
      rows: filtered.slice(startIndex, startIndex + pageSize),
      pagination: {
        page,
        pageSize,
        total,
        totalPages,
      },
    };
  }

  async resolveAbsenceWarning(body: {
    alertId?: string | null;
    studentId: string;
    clubId: string;
    status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
    resolvedNote?: string;
    severity?: AbsenceWarningSeverity;
    consecutiveAbsences?: number;
    totalUnexcused?: number;
  }): Promise<{ saved: true; alertId: string }> {
    const dbSeverity = body.severity === 'CRITICAL' ? 'CRITICAL' : 'WARNING';
    if (body.alertId) {
      const updated = await this.prisma.absenceAlert.update({
        where: { id: body.alertId },
        data: {
          status: body.status,
          resolvedNote: body.resolvedNote?.trim() || null,
        },
      });
      return { saved: true, alertId: updated.id };
    }

    const existing = await this.prisma.absenceAlert.findFirst({
      where: { studentId: body.studentId, clubId: body.clubId },
    });

    if (existing) {
      const updated = await this.prisma.absenceAlert.update({
        where: { id: existing.id },
        data: {
          status: body.status,
          resolvedNote: body.resolvedNote?.trim() || null,
        },
      });
      return { saved: true, alertId: updated.id };
    }

    const created = await this.prisma.absenceAlert.create({
      data: {
        studentId: body.studentId,
        clubId: body.clubId,
        reason: 'Cảnh báo sớm vắng học tự động',
        consecutiveAbsences: body.consecutiveAbsences ?? 0,
        totalUnexcused: body.totalUnexcused ?? 0,
        severity: dbSeverity,
        status: body.status,
        resolvedNote: body.resolvedNote?.trim() || null,
      },
    });
    return { saved: true, alertId: created.id };
  }
}

