import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AttendanceStatus, Prisma, Session, UserRole } from '@prisma/client';
import {
  AttendanceSessionDetail,
  AttendanceStatusType,
  AttendanceStudentRow,
  AttendanceUnlockRequestItem,
  CalendarClubItem,
  CalendarSessionItem,
} from '@scms/shared';
import ExcelJS from 'exceljs';
import { PrismaService } from '../prisma/prisma.service';
import { RequestUser } from '../common/decorators/current-user.decorator';

interface ParsedRosterRow {
  mshs: string;
  fullName: string;
  className: string;
  teacherNote?: string;
}

@Injectable()
export class AttendanceService {
  constructor(private readonly prisma: PrismaService) {}

  getVnDateString(date = new Date()): string {
    return new Date(date.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
  }

  private getVnDayBounds(dateStr: string): { startUtc: Date; endUtc: Date } {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      throw new BadRequestException('Định dạng ngày không hợp lệ (YYYY-MM-DD).');
    }
    return {
      startUtc: new Date(`${dateStr}T00:00:00.000+07:00`),
      endUtc: new Date(`${dateStr}T23:59:59.999+07:00`),
    };
  }

  private computeLockState(session: Session): {
    isEditable: boolean;
    lockState: AttendanceSessionDetail['lockState'];
    expiresAt: string;
  } {
    const dateStr = this.getVnDateString(session.sessionDate);
    const { endUtc } = this.getVnDayBounds(dateStr);
    const now = new Date();

    if (now <= endUtc) {
      return {
        isEditable: true,
        lockState: 'OPEN_TODAY',
        expiresAt: endUtc.toISOString(),
      };
    }

    if (session.unlockedUntil && session.unlockedUntil > now) {
      return {
        isEditable: true,
        lockState: 'UNLOCKED_BY_ADMIN',
        expiresAt: session.unlockedUntil.toISOString(),
      };
    }

    return {
      isEditable: false,
      lockState: 'LOCKED_AFTER_24H',
      expiresAt: endUtc.toISOString(),
    };
  }

  private async ensureDefaultClubId(): Promise<string> {
    const existingClub = await this.prisma.club.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'asc' },
    });
    if (existingClub) {
      return existingClub.id;
    }

    let year = await this.prisma.academicYear.findFirst({
      where: { isCurrent: true },
    });
    if (!year) {
      year = await this.prisma.academicYear.create({
        data: {
          name: '2026-2027',
          startDate: new Date('2026-08-01T00:00:00.000+07:00'),
          endDate: new Date('2027-06-30T23:59:59.000+07:00'),
          isCurrent: true,
        },
      });
    }

    const createdClub = await this.prisma.club.create({
      data: {
        code: 'FPT-EVENT-DEFAULT',
        name: 'CLB Sự kiện & Ngoại khóa FPT School Huế',
        academicYearId: year.id,
        scheduleRule: 'Theo lịch sinh hoạt CLB trong ngày',
        isActive: true,
      },
    });
    return createdClub.id;
  }

  async getCalendarMonth(monthInput?: string): Promise<{
    month: string;
    clubs: CalendarClubItem[];
    sessions: CalendarSessionItem[];
  }> {
    await this.ensureDefaultClubId();
    const monthStr =
      monthInput && /^\d{4}-\d{2}$/.test(monthInput)
        ? monthInput
        : this.getVnDateString().slice(0, 7);

    const [yearNum, monthNum] = monthStr.split('-').map(Number);
    const lastDay = new Date(Date.UTC(yearNum, monthNum, 0)).getUTCDate();
    const startUtc = new Date(`${monthStr}-01T00:00:00.000+07:00`);
    const endUtc = new Date(
      `${monthStr}-${String(lastDay).padStart(2, '0')}T23:59:59.999+07:00`,
    );

    const [clubs, sessions] = await Promise.all([
      this.prisma.club.findMany({
        where: { isActive: true },
        orderBy: { name: 'asc' },
        select: { id: true, code: true, name: true, scheduleRule: true },
      }),
      this.prisma.session.findMany({
        where: { sessionDate: { gte: startUtc, lte: endUtc } },
        include: {
          club: { select: { name: true } },
          _count: { select: { attendanceRecords: true } },
        },
        orderBy: [{ sessionDate: 'asc' }, { startTime: 'asc' }],
      }),
    ]);

    return {
      month: monthStr,
      clubs,
      sessions: sessions.map((s) => {
        const lock = this.computeLockState(s);
        return {
          id: s.id,
          date: this.getVnDateString(s.sessionDate),
          clubId: s.clubId,
          clubName: s.club.name,
          startTime: s.startTime,
          endTime: s.endTime,
          topic: s.topic,
          isEditable: lock.isEditable,
          lockState: lock.lockState,
          studentCount: s._count.attendanceRecords,
        };
      }),
    };
  }

  async getOrCreateSessionByDate(
    dateInput?: string,
    clubIdInput?: string,
    allowCreate = true,
  ): Promise<AttendanceSessionDetail> {
    const dateStr = dateInput || this.getVnDateString();
    const { startUtc, endUtc } = this.getVnDayBounds(dateStr);
    const clubId = clubIdInput || (await this.ensureDefaultClubId());

    let session = await this.prisma.session.findFirst({
      where: {
        clubId,
        sessionDate: { gte: startUtc, lte: endUtc },
      },
      include: { club: true },
    });

    if (!session) {
      if (!allowCreate) {
        throw new NotFoundException(
          'Buổi học này chưa được Admin tạo trên lịch trình.',
        );
      }
      session = await this.prisma.session.create({
        data: {
          clubId,
          sessionDate: startUtc,
          startTime: '08:00',
          endTime: '09:30',
          topic: `Điểm danh ngày ${dateStr}`,
        },
        include: { club: true },
      });
    }

    return this.buildSessionDetail(session.id);
  }

  async buildSessionDetail(sessionId: string): Promise<AttendanceSessionDetail> {
    let session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      include: {
        club: true,
        attendanceRecords: {
          include: {
            student: true,
            markedBy: { select: { fullName: true } },
          },
          orderBy: [{ student: { className: 'asc' } }, { student: { mshs: 'asc' } }],
        },
      },
    });

    if (!session) {
      throw new NotFoundException('Không tìm thấy buổi điểm danh.');
    }

    // Sync active club enrollments into attendanceRecords so roster is always up to date
    const activeEnrollments = await this.prisma.clubEnrollment.findMany({
      where: { clubId: session.clubId, isActive: true },
      select: { studentId: true },
    });
    const existingIds = new Set(session.attendanceRecords.map((r) => r.studentId));
    const missingStudentIds = activeEnrollments
      .map((e) => e.studentId)
      .filter((id) => !existingIds.has(id));

    if (missingStudentIds.length > 0) {
      await this.prisma.attendanceRecord.createMany({
        data: missingStudentIds.map((studentId) => ({
          sessionId: session!.id,
          studentId,
          status: AttendanceStatus.PRESENT,
        })),
        skipDuplicates: true,
      });

      session = await this.prisma.session.findUnique({
        where: { id: sessionId },
        include: {
          club: true,
          attendanceRecords: {
            include: {
              student: true,
              markedBy: { select: { fullName: true } },
            },
            orderBy: [{ student: { className: 'asc' } }, { student: { mshs: 'asc' } }],
          },
        },
      });
      if (!session) {
        throw new NotFoundException('Không tìm thấy buổi điểm danh.');
      }
    }

    const { isEditable, lockState, expiresAt } = this.computeLockState(session);

    const auditLogs = await this.prisma.auditLog.findMany({
      where: {
        entityType: 'Session',
        entityId: session.id,
        action: 'ATTENDANCE_UNLOCK_REQUESTED',
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    const unlockRequests: AttendanceUnlockRequestItem[] = auditLogs.map((log) => {
      const meta = (log.metadata || {}) as Record<string, unknown>;
      return {
        id: log.id,
        reason: String(meta.reason || ''),
        requestedByName: String(meta.requestedByName || 'Người dùng'),
        requestedByEmail: String(meta.requestedByEmail || ''),
        requestedByRole: String(meta.requestedByRole || ''),
        createdAt: log.createdAt.toISOString(),
      };
    });

    const records: AttendanceStudentRow[] = session.attendanceRecords.map((rec) => {
      const parsed = this.parseNoteFields(rec.teacherNote);
      return {
        studentId: rec.studentId,
        mshs: rec.student.mshs,
        fullName: rec.student.fullName,
        className: rec.student.className,
        status: rec.status as AttendanceStatusType,
        teacherNote: parsed.teacherNote,
        proctorComment: parsed.proctorComment,
        parentRequestReason: parsed.parentRequestReason,
        emergencyNotice: parsed.emergencyNotice,
        markedAt: rec.markedAt.toISOString(),
        updatedAt: rec.updatedAt.toISOString(),
        markedByName: rec.markedBy?.fullName || null,
      };
    });

    return {
      id: session.id,
      date: this.getVnDateString(session.sessionDate),
      clubId: session.clubId,
      clubName: session.club.name,
      startTime: session.startTime,
      endTime: session.endTime,
      isEditable,
      lockState,
      expiresAt,
      unlockedUntil: session.unlockedUntil ? session.unlockedUntil.toISOString() : null,
      unlockReason: session.unlockReason || null,
      records,
      unlockRequests,
    };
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
        // Fallback to plain text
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

  private normalizeHeader(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
  }

  private parseCsvLine(line: string, delimiter: string): string[] {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  }

  private async parseRosterFile(
    buffer: Buffer,
    originalName: string,
  ): Promise<ParsedRosterRow[]> {
    const ext = originalName.toLowerCase().split('.').pop();
    const rawRows: string[][] = [];

    if (ext === 'csv') {
      const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        throw new BadRequestException('File CSV phải có dòng tiêu đề và ít nhất 1 học sinh.');
      }
      const delimiter = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
      for (const line of lines) {
        rawRows.push(this.parseCsvLine(line, delimiter));
      }
    } else if (ext === 'xlsx') {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
      const sheet = workbook.worksheets[0];
      if (!sheet) {
        throw new BadRequestException('File Excel không có trang tính nào.');
      }
      sheet.eachRow((row) => {
        const vals = (row.values as unknown[]).slice(1).map((cell) => {
          if (cell === null || cell === undefined) return '';
          if (typeof cell === 'object' && 'text' in (cell as Record<string, unknown>)) {
            return String((cell as Record<string, unknown>).text || '').trim();
          }
          return String(cell).trim();
        });
        if (vals.some((v) => v.length > 0)) {
          rawRows.push(vals);
        }
      });
    } else {
      throw new BadRequestException('Chỉ hỗ trợ định dạng file .csv hoặc .xlsx.');
    }

    if (rawRows.length < 2) {
      throw new BadRequestException('Danh sách tải lên không có dữ liệu học sinh.');
    }

    const headers = rawRows[0].map((h) => this.normalizeHeader(h));
    const mshsIdx = headers.findIndex((h) =>
      ['mshs', 'mahocsinh', 'mahs', 'studentcode', 'code'].includes(h),
    );
    const nameIdx = headers.findIndex((h) =>
      ['hovaten', 'hoten', 'fullname', 'tenhocsinh', 'ten', 'name'].includes(h),
    );
    const classIdx = headers.findIndex((h) =>
      ['lop', 'lophoc', 'class', 'classname'].includes(h),
    );
    const noteIdx = headers.findIndex((h) => ['ghichu', 'note', 'notes'].includes(h));

    if (mshsIdx === -1 || nameIdx === -1 || classIdx === -1) {
      throw new BadRequestException(
        'File thiếu cột bắt buộc. Cần có các cột: MSHS, Họ và tên, Lớp (tùy chọn thêm Ghi chú).',
      );
    }

    const parsed: ParsedRosterRow[] = [];
    const seenMshs = new Set<string>();

    for (let i = 1; i < rawRows.length; i += 1) {
      const cols = rawRows[i];
      const mshs = (cols[mshsIdx] || '').trim().toUpperCase();
      const fullName = (cols[nameIdx] || '').trim();
      const className = (cols[classIdx] || '').trim();
      const teacherNote = noteIdx >= 0 ? (cols[noteIdx] || '').trim() : undefined;

      if (!mshs || !fullName) continue;
      if (seenMshs.has(mshs)) continue;
      seenMshs.add(mshs);

      parsed.push({
        mshs,
        fullName,
        className: className || 'Chưa phân lớp',
        teacherNote: teacherNote || undefined,
      });
    }

    if (parsed.length === 0) {
      throw new BadRequestException('Không tìm thấy dòng học sinh hợp lệ nào trong file.');
    }

    return parsed;
  }

  async uploadRoster(
    sessionId: string,
    fileBuffer: Buffer,
    originalName: string,
    user: RequestUser,
  ): Promise<{ importedCount: number; session: AttendanceSessionDetail }> {
    const session = await this.prisma.session.findUnique({ where: { id: sessionId } });
    if (!session) {
      throw new NotFoundException('Không tìm thấy buổi điểm danh.');
    }

    const { isEditable } = this.computeLockState(session);
    if (!isEditable) {
      throw new ForbiddenException(
        'Buổi điểm danh đã quá 24 giờ và bị khóa. Vui lòng gửi yêu cầu mở khóa tới Quản trị viên.',
      );
    }

    const rows = await this.parseRosterFile(fileBuffer, originalName);

    await this.prisma.$transaction(async (tx) => {
      for (const row of rows) {
        const student = await tx.student.upsert({
          where: { mshs: row.mshs },
          update: {
            fullName: row.fullName,
            className: row.className,
          },
          create: {
            mshs: row.mshs,
            fullName: row.fullName,
            className: row.className,
            parentName: 'Đang cập nhật',
            parentPhone: '0000000000',
          },
        });

        await tx.clubEnrollment.upsert({
          where: {
            clubId_studentId: {
              clubId: session.clubId,
              studentId: student.id,
            },
          },
          update: { isActive: true },
          create: {
            clubId: session.clubId,
            studentId: student.id,
            isActive: true,
          },
        });

        await tx.attendanceRecord.upsert({
          where: {
            sessionId_studentId: {
              sessionId: session.id,
              studentId: student.id,
            },
          },
          update: row.teacherNote !== undefined ? { teacherNote: row.teacherNote } : {},
          create: {
            sessionId: session.id,
            studentId: student.id,
            status: AttendanceStatus.PRESENT,
            teacherNote: row.teacherNote || null,
            markedById: user.id,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: 'ATTENDANCE_ROSTER_UPLOADED',
          entityType: 'Session',
          entityId: session.id,
          metadata: {
            fileName: originalName,
            importedCount: rows.length,
          } as Prisma.InputJsonValue,
        },
      });
    });

    return {
      importedCount: rows.length,
      session: await this.buildSessionDetail(session.id),
    };
  }

  async markSingle(
    sessionId: string,
    studentId: string,
    payload: {
      status?: AttendanceStatus;
      teacherNote?: string;
      proctorComment?: string;
      parentRequestReason?: string;
      emergencyNotice?: string;
    },
    user: RequestUser,
  ): Promise<AttendanceStudentRow> {
    const session = await this.prisma.session.findUnique({ where: { id: sessionId } });
    if (!session) {
      throw new NotFoundException('Không tìm thấy buổi điểm danh.');
    }

    const { isEditable } = this.computeLockState(session);
    if (!isEditable) {
      throw new ForbiddenException(
        'Buổi điểm danh đã khóa sau 24 giờ. Chỉ có thể xem hoặc gửi yêu cầu mở khóa tới Quản trị viên.',
      );
    }

    const isAdminUser =
      user.role === UserRole.SUPER_ADMIN || user.role === UserRole.CLUB_ADMIN;
    const isTouchingAdminFields =
      payload.proctorComment !== undefined ||
      payload.parentRequestReason !== undefined ||
      payload.emergencyNotice !== undefined;

    if (!isAdminUser && isTouchingAdminFields) {
      throw new ForbiddenException(
        'Chỉ Chủ nhiệm CLB hoặc Admin mới có quyền cập nhật nhận xét giám thị, lý do phụ huynh và thông báo khẩn.',
      );
    }

    const sessionDateStr = this.getVnDateString(session.sessionDate);
    const todayVn = this.getVnDateString();
    const isTouchingEvaluation =
      payload.teacherNote !== undefined || isTouchingAdminFields;

    if (
      user.role === UserRole.CLUB_TEACHER &&
      payload.teacherNote !== undefined &&
      sessionDateStr !== todayVn
    ) {
      throw new ForbiddenException(
        'Chỉ được đánh giá học sinh trong ngày hôm nay (không thể đánh giá ngày quá khứ hoặc tương lai).',
      );
    }

    const existing = await this.prisma.attendanceRecord.findUnique({
      where: { sessionId_studentId: { sessionId, studentId } },
    });
    const prevParsed = this.parseNoteFields(existing?.teacherNote);
    const nextFields = {
      teacherNote:
        payload.teacherNote !== undefined
          ? payload.teacherNote.trim() || null
          : prevParsed.teacherNote,
      proctorComment:
        payload.proctorComment !== undefined
          ? payload.proctorComment.trim() || null
          : prevParsed.proctorComment,
      parentRequestReason:
        payload.parentRequestReason !== undefined
          ? payload.parentRequestReason.trim() || null
          : prevParsed.parentRequestReason,
      emergencyNotice:
        payload.emergencyNotice !== undefined
          ? payload.emergencyNotice.trim() || null
          : prevParsed.emergencyNotice,
    };
    const serializedNote = this.serializeNoteFields(nextFields);

    const record = await this.prisma.attendanceRecord.upsert({
      where: {
        sessionId_studentId: { sessionId, studentId },
      },
      update: {
        ...(payload.status ? { status: payload.status } : {}),
        ...(isTouchingEvaluation ? { teacherNote: serializedNote } : {}),
        markedById: user.id,
      },
      create: {
        sessionId,
        studentId,
        status: payload.status || AttendanceStatus.PRESENT,
        teacherNote: serializedNote,
        markedById: user.id,
      },
      include: {
        student: true,
        markedBy: { select: { fullName: true } },
      },
    });

    const savedParsed = this.parseNoteFields(record.teacherNote);
    return {
      studentId: record.studentId,
      mshs: record.student.mshs,
      fullName: record.student.fullName,
      className: record.student.className,
      status: record.status as AttendanceStatusType,
      teacherNote: savedParsed.teacherNote,
      proctorComment: savedParsed.proctorComment,
      parentRequestReason: savedParsed.parentRequestReason,
      emergencyNotice: savedParsed.emergencyNotice,
      markedAt: record.markedAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
      markedByName: record.markedBy?.fullName || null,
    };
  }

  async requestUnlock(
    sessionId: string,
    reason: string,
    user: RequestUser,
  ): Promise<AttendanceSessionDetail> {
    const session = await this.prisma.session.findUnique({ where: { id: sessionId } });
    if (!session) {
      throw new NotFoundException('Không tìm thấy buổi điểm danh.');
    }

    const actor = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { fullName: true, email: true, role: true },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId: user.id,
        action: 'ATTENDANCE_UNLOCK_REQUESTED',
        entityType: 'Session',
        entityId: session.id,
        metadata: {
          reason,
          requestedByName: actor?.fullName || user.email,
          requestedByEmail: actor?.email || user.email,
          requestedByRole: actor?.role || user.role,
          sessionDate: this.getVnDateString(session.sessionDate),
        } as Prisma.InputJsonValue,
      },
    });

    return this.buildSessionDetail(session.id);
  }

  async unlockSession(
    sessionId: string,
    reason: string,
    user: RequestUser,
  ): Promise<AttendanceSessionDetail> {
    if (user.role !== UserRole.SUPER_ADMIN && user.role !== UserRole.CLUB_ADMIN) {
      throw new ForbiddenException(
        'Chỉ SUPER_ADMIN hoặc CLUB_ADMIN mới có quyền mở khóa buổi điểm danh.',
      );
    }

    const session = await this.prisma.session.findUnique({ where: { id: sessionId } });
    if (!session) {
      throw new NotFoundException('Không tìm thấy buổi điểm danh.');
    }

    const unlockedUntil = new Date(Date.now() + 24 * 3600_000);

    await this.prisma.$transaction(async (tx) => {
      await tx.session.update({
        where: { id: session.id },
        data: {
          unlockedUntil,
          unlockedById: user.id,
          unlockReason: reason,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: 'ATTENDANCE_UNLOCKED',
          entityType: 'Session',
          entityId: session.id,
          metadata: {
            reason,
            unlockedUntil: unlockedUntil.toISOString(),
          } as Prisma.InputJsonValue,
        },
      });
    });

    return this.buildSessionDetail(session.id);
  }

  async buildTemplateWorkbook(): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('DanhSachHocSinh');
    sheet.columns = [
      { header: 'MSHS', key: 'mshs', width: 16 },
      { header: 'Họ và tên', key: 'fullName', width: 28 },
      { header: 'Lớp', key: 'className', width: 14 },
      { header: 'Ghi chú', key: 'teacherNote', width: 28 },
    ];
    sheet.addRow({
      mshs: 'HS2026001',
      fullName: 'Nguyễn Minh Khôi',
      className: '10A1',
      teacherNote: '',
    });
    sheet.addRow({
      mshs: 'HS2026002',
      fullName: 'Trần Thảo Vy',
      className: '10A2',
      teacherNote: 'Thành viên mới',
    });
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  async buildExportWorkbook(sessionId: string): Promise<{ buffer: Buffer; dateStr: string }> {
    const detail = await this.buildSessionDetail(sessionId);
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('DiemDanh');
    sheet.columns = [
      { header: 'MSHS', key: 'mshs', width: 16 },
      { header: 'Họ và tên', key: 'fullName', width: 28 },
      { header: 'Lớp', key: 'className', width: 14 },
      { header: 'Trạng thái', key: 'statusLabel', width: 20 },
      { header: 'Ghi chú', key: 'teacherNote', width: 32 },
    ];
    const statusMap: Record<AttendanceStatusType, string> = {
      PRESENT: 'Có mặt',
      ABSENT_EXCUSED: 'Vắng có phép',
      ABSENT_UNEXCUSED: 'Không có mặt',
      LATE: 'Đi muộn',
    };
    for (const row of detail.records) {
      sheet.addRow({
        mshs: row.mshs,
        fullName: row.fullName,
        className: row.className,
        statusLabel: statusMap[row.status] || row.status,
        teacherNote: row.teacherNote || '',
      });
    }
    return {
      buffer: Buffer.from(await workbook.xlsx.writeBuffer()),
      dateStr: detail.date,
    };
  }
}
