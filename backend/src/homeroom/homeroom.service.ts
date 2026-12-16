import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import {
  AttendanceStatusType,
  HomeroomAbsenceTargetItem,
  HomeroomScheduleSessionItem,
  HomeroomStudentItem,
} from '@scms/shared';
import { RequestUser } from '../common/decorators/current-user.decorator';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { ReportAbsenceDto } from './dto/report-absence.dto';

@Injectable()
export class HomeroomService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
  ) {}

  private getVnDateString(date = new Date()): string {
    return new Date(date.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
  }

  private getMondayOfVnWeek(dateStr?: string): string {
    const baseStr =
      dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
        ? dateStr
        : this.getVnDateString();
    const d = new Date(`${baseStr}T12:00:00.000+07:00`);
    const vnDate = new Date(d.getTime() + 7 * 3600_000);
    const day = vnDate.getUTCDay();
    const diff = day === 0 ? -6 : 1 - day;
    vnDate.setUTCDate(vnDate.getUTCDate() + diff);
    return vnDate.toISOString().slice(0, 10);
  }

  private addDays(dateStr: string, days: number): string {
    const d = new Date(`${dateStr}T12:00:00.000Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  }

  private parseNoteFields(raw: string | null | undefined): {
    teacherNote: string | null;
    proctorComment: string | null;
    parentRequestReason: string | null;
    emergencyNotice: string | null;
  } {
    if (!raw) {
      return {
        teacherNote: null,
        proctorComment: null,
        parentRequestReason: null,
        emergencyNotice: null,
      };
    }
    if (raw.startsWith('{"__scms":1')) {
      try {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        return {
          teacherNote:
            typeof parsed.teacherNote === 'string' && parsed.teacherNote
              ? parsed.teacherNote
              : null,
          proctorComment:
            typeof parsed.proctorComment === 'string' && parsed.proctorComment
              ? parsed.proctorComment
              : null,
          parentRequestReason:
            typeof parsed.parentRequestReason === 'string' &&
            parsed.parentRequestReason
              ? parsed.parentRequestReason
              : null,
          emergencyNotice:
            typeof parsed.emergencyNotice === 'string' && parsed.emergencyNotice
              ? parsed.emergencyNotice
              : null,
        };
      } catch {
        // Fallback
      }
    }
    return {
      teacherNote: raw,
      proctorComment: null,
      parentRequestReason: null,
      emergencyNotice: null,
    };
  }

  private serializeNoteFields(fields: {
    teacherNote: string | null;
    proctorComment: string | null;
    parentRequestReason: string | null;
    emergencyNotice: string | null;
  }): string | null {
    const hasExtra =
      Boolean(fields.proctorComment) ||
      Boolean(fields.parentRequestReason) ||
      Boolean(fields.emergencyNotice);
    if (!hasExtra) {
      return fields.teacherNote || null;
    }
    return JSON.stringify({
      __scms: 1,
      teacherNote: fields.teacherNote || '',
      proctorComment: fields.proctorComment || '',
      parentRequestReason: fields.parentRequestReason || '',
      emergencyNotice: fields.emergencyNotice || '',
    });
  }

  private async resolveTargetClass(
    user: RequestUser,
    requestedClass?: string,
  ): Promise<{ lockedClass: string | null; activeClass: string | undefined }> {
    const dbUser = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { homeroomClass: true, role: true },
    });

    if (dbUser?.role === UserRole.HOMEROOM_TEACHER && dbUser.homeroomClass) {
      return {
        lockedClass: dbUser.homeroomClass,
        activeClass: dbUser.homeroomClass,
      };
    }

    return {
      lockedClass: null,
      activeClass: requestedClass?.trim() || undefined,
    };
  }

  async getStudents(user: RequestUser, classNameParam?: string): Promise<{
    lockedClass: string | null;
    classes: string[];
    students: HomeroomStudentItem[];
  }> {
    const { lockedClass, activeClass } = await this.resolveTargetClass(
      user,
      classNameParam,
    );

    const [allClassesRaw, studentsRaw] = await Promise.all([
      this.prisma.student.findMany({
        where: { isActive: true },
        distinct: ['className'],
        orderBy: { className: 'asc' },
        select: { className: true },
      }),
      this.prisma.student.findMany({
        where: {
          isActive: true,
          ...(activeClass ? { className: activeClass } : {}),
        },
        include: {
          enrollments: {
            where: { isActive: true },
            include: {
              club: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  scheduleRule: true,
                  location: true,
                },
              },
            },
          },
        },
        orderBy: [{ className: 'asc' }, { mshs: 'asc' }],
      }),
    ]);

    return {
      lockedClass,
      classes: allClassesRaw.map((c) => c.className),
      students: studentsRaw.map((s) => ({
        id: s.id,
        mshs: s.mshs,
        fullName: s.fullName,
        className: s.className,
        parentName: s.parentName,
        parentPhone: s.parentPhone,
        clubs: s.enrollments.map((e) => ({
          clubId: e.club.id,
          clubCode: e.club.code,
          clubName: e.club.name,
          scheduleRule: e.club.scheduleRule ?? null,
          location: e.club.location ?? null,
        })),
      })),
    };
  }

  async getClassSchedule(
    user: RequestUser,
    weekStartParam?: string,
    classNameParam?: string,
  ): Promise<{
    weekStart: string;
    weekEnd: string;
    lockedClass: string | null;
    classes: string[];
    sessions: HomeroomScheduleSessionItem[];
  }> {
    if (weekStartParam && !/^\d{4}-\d{2}-\d{2}$/.test(weekStartParam)) {
      throw new BadRequestException('weekStart phải theo định dạng YYYY-MM-DD.');
    }

    const { lockedClass, activeClass } = await this.resolveTargetClass(
      user,
      classNameParam,
    );

    const weekStart = this.getMondayOfVnWeek(weekStartParam);
    const weekEnd = this.addDays(weekStart, 6);
    const startUtc = new Date(`${weekStart}T00:00:00.000+07:00`);
    const endUtc = new Date(`${weekEnd}T23:59:59.999+07:00`);

    const [allClassesRaw, sessionsRaw] = await Promise.all([
      this.prisma.student.findMany({
        where: { isActive: true },
        distinct: ['className'],
        orderBy: { className: 'asc' },
        select: { className: true },
      }),
      this.prisma.session.findMany({
        where: {
          sessionDate: { gte: startUtc, lte: endUtc },
          club: {
            enrollments: {
              some: {
                isActive: true,
                student: {
                  isActive: true,
                  ...(activeClass ? { className: activeClass } : {}),
                },
              },
            },
          },
        },
        include: {
          club: {
            include: {
              enrollments: {
                where: {
                  isActive: true,
                  student: {
                    isActive: true,
                    ...(activeClass ? { className: activeClass } : {}),
                  },
                },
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
        },
        orderBy: [{ sessionDate: 'asc' }, { startTime: 'asc' }],
      }),
    ]);

    return {
      weekStart,
      weekEnd,
      lockedClass,
      classes: allClassesRaw.map((c) => c.className),
      sessions: sessionsRaw.map((s) => ({
        id: s.id,
        clubId: s.clubId,
        clubCode: s.club.code,
        clubName: s.club.name,
        location: s.club.location ?? null,
        date: this.getVnDateString(s.sessionDate),
        startTime: s.startTime,
        endTime: s.endTime,
        topic: s.topic ?? null,
        classStudents: s.club.enrollments.map((e) => e.student),
      })),
    };
  }

  async getAbsenceTargets(
    user: RequestUser,
    dateParam?: string,
    classNameParam?: string,
  ): Promise<{
    date: string;
    lockedClass: string | null;
    classes: string[];
    items: HomeroomAbsenceTargetItem[];
  }> {
    const date =
      dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
        ? dateParam
        : this.getVnDateString();

    const { lockedClass, activeClass } = await this.resolveTargetClass(
      user,
      classNameParam,
    );

    const startUtc = new Date(`${date}T00:00:00.000+07:00`);
    const endUtc = new Date(`${date}T23:59:59.999+07:00`);

    const [allClassesRaw, sessions] = await Promise.all([
      this.prisma.student.findMany({
        where: { isActive: true },
        distinct: ['className'],
        orderBy: { className: 'asc' },
        select: { className: true },
      }),
      this.prisma.session.findMany({
        where: {
          sessionDate: { gte: startUtc, lte: endUtc },
        },
        include: {
          club: {
            include: {
              enrollments: {
                where: {
                  isActive: true,
                  student: {
                    isActive: true,
                    ...(activeClass ? { className: activeClass } : {}),
                  },
                },
                include: {
                  student: true,
                },
              },
            },
          },
          attendanceRecords: true,
        },
        orderBy: { startTime: 'asc' },
      }),
    ]);

    const items: HomeroomAbsenceTargetItem[] = [];
    for (const s of sessions) {
      const recordMap = new Map(
        s.attendanceRecords.map((r) => [r.studentId, r]),
      );
      for (const enr of s.club.enrollments) {
        const rec = recordMap.get(enr.studentId);
        const parsed = this.parseNoteFields(rec?.teacherNote);
        items.push({
          studentId: enr.student.id,
          mshs: enr.student.mshs,
          fullName: enr.student.fullName,
          className: enr.student.className,
          sessionId: s.id,
          clubId: s.clubId,
          clubName: s.club.name,
          date,
          startTime: s.startTime,
          endTime: s.endTime,
          status: (rec?.status as AttendanceStatusType) || 'PRESENT',
          parentRequestReason: parsed.parentRequestReason,
        });
      }
    }

    return {
      date,
      lockedClass,
      classes: allClassesRaw.map((c) => c.className),
      items,
    };
  }

  async reportAbsence(
    user: RequestUser,
    dto: ReportAbsenceDto,
  ): Promise<{ updated: true }> {
    const [session, student] = await Promise.all([
      this.prisma.session.findUnique({
        where: { id: dto.sessionId },
        include: { club: { select: { name: true } } },
      }),
      this.prisma.student.findUnique({ where: { id: dto.studentId } }),
    ]);
    if (!session) {
      throw new NotFoundException('Không tìm thấy buổi học.');
    }
    if (!student) {
      throw new NotFoundException('Không tìm thấy học sinh.');
    }

    const { lockedClass } = await this.resolveTargetClass(user);
    if (lockedClass && student.className !== lockedClass) {
      throw new ForbiddenException(
        'Bạn chỉ có thể báo vắng cho học sinh thuộc lớp mình phụ trách.',
      );
    }

    const existing = await this.prisma.attendanceRecord.findUnique({
      where: {
        sessionId_studentId: {
          sessionId: dto.sessionId,
          studentId: dto.studentId,
        },
      },
    });
    const prev = this.parseNoteFields(existing?.teacherNote);
    const serialized = this.serializeNoteFields({
      ...prev,
      parentRequestReason: dto.reason.trim(),
    });

    await this.prisma.attendanceRecord.upsert({
      where: {
        sessionId_studentId: {
          sessionId: dto.sessionId,
          studentId: dto.studentId,
        },
      },
      update: {
        status: dto.status,
        teacherNote: serialized,
        markedById: user.id,
      },
      create: {
        sessionId: dto.sessionId,
        studentId: dto.studentId,
        status: dto.status,
        teacherNote: serialized,
        markedById: user.id,
      },
    });

    const statusLabel =
      dto.status === 'ABSENT_EXCUSED' ? 'Vắng có phép' : 'Vắng không phép';
    const sessionDateStr = this.getVnDateString(session.sessionDate);
    await this.notificationsService.notifyRoles({
      senderId: user.id,
      senderName: user.fullName,
      senderRole: user.role as UserRole,
      targetRoles: [UserRole.CLUB_ADMIN, UserRole.SUPER_ADMIN],
      title: `Báo vắng trực tiếp: ${student.fullName} (${student.className})`,
      message: `${user.fullName} đã báo ${statusLabel} cho học sinh ${student.fullName} (${student.mshs}) buổi ${session.club.name} ngày ${sessionDateStr}. Lý do: ${dto.reason.trim()}`,
    });

    return { updated: true };
  }
}

