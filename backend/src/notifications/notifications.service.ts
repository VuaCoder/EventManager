import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { NotificationChannel, NotificationStatus, Prisma, UserRole } from '@prisma/client';
import {
  AdminTransportStudentRow,
  InAppNotificationItem,
  NotificationsListResponse,
  ParentNotificationHistoryItem,
  ParentRecipientItem,
  TransportHandoverStatus,
  TransportRouteItem,
  TransportStudentClubInfo,
  UserRole as SharedUserRole,
} from '@scms/shared';
import nodemailer from 'nodemailer';
import { Observable, Subject, filter, map } from 'rxjs';
import { RequestUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { SendNotificationDto } from './dto/send-notification.dto';
import { NotificationsGateway } from './notifications.gateway';

interface StreamEvent {
  recipientId: string;
  item: InAppNotificationItem;
}

@Injectable()
export class NotificationsService {
  private readonly stream$ = new Subject<StreamEvent>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: NotificationsGateway,
  ) {}

  private toNotificationItem(log: {
    id: string;
    metadata: Prisma.JsonValue;
    createdAt: Date;
  }): InAppNotificationItem {
    const meta = (log.metadata || {}) as Record<string, unknown>;
    return {
      id: log.id,
      title: String(meta.title || 'Thông báo'),
      message: String(meta.message || ''),
      senderName: String(meta.senderName || 'Chủ nhiệm CLB'),
      senderRole: (meta.senderRole as SharedUserRole) || SharedUserRole.CLUB_ADMIN,
      targetRoles: Array.isArray(meta.targetRoles)
        ? (meta.targetRoles as SharedUserRole[])
        : [],
      isRead: Boolean(meta.isRead),
      readAt: meta.readAt ? String(meta.readAt) : null,
      createdAt: log.createdAt.toISOString(),
    };
  }

  subscribeForUser(userId: string): Observable<MessageEvent> {
    return this.stream$.asObservable().pipe(
      filter((event) => event.recipientId === userId),
      map(
        (event) =>
          ({
            data: event.item,
          }) as MessageEvent,
      ),
    );
  }

  async listForUser(userId: string): Promise<NotificationsListResponse> {
    const logs = await this.prisma.auditLog.findMany({
      where: {
        action: 'IN_APP_NOTIFICATION',
        entityType: 'UserNotification',
        entityId: userId,
      },
      orderBy: { createdAt: 'desc' },
      take: 40,
    });

    const items = logs.map((log) => this.toNotificationItem(log));
    const unreadCount = items.filter((item) => !item.isRead).length;

    return {
      unreadCount,
      items,
    };
  }

  async sendNotification(
    sender: RequestUser,
    dto: SendNotificationDto,
  ): Promise<{ sentCount: number }> {
    const uniqueRoles = Array.from(new Set(dto.targetRoles)) as UserRole[];
    const recipients = await this.prisma.user.findMany({
      where: {
        isActive: true,
        role: { in: uniqueRoles },
      },
      select: { id: true },
    });

    if (recipients.length === 0) {
      return { sentCount: 0 };
    }

    const title = dto.title.trim();
    const message = dto.message.trim();

    const createdLogs = await Promise.all(
      recipients.map((recipient) =>
        this.prisma.auditLog.create({
          data: {
            actorId: sender.id,
            action: 'IN_APP_NOTIFICATION',
            entityType: 'UserNotification',
            entityId: recipient.id,
            metadata: {
              title,
              message,
              senderName: sender.fullName,
              senderRole: sender.role,
              targetRoles: uniqueRoles,
              isRead: false,
              readAt: null,
            },
          },
        }),
      ),
    );

    for (const log of createdLogs) {
      if (!log.entityId) continue;
      const item = this.toNotificationItem(log);
      this.stream$.next({
        recipientId: log.entityId,
        item,
      });
      this.gateway.emitToUser(log.entityId, item);
    }

    return { sentCount: createdLogs.length };
  }

  async markAsRead(
    userId: string,
    notificationId: string,
  ): Promise<InAppNotificationItem> {
    const existing = await this.prisma.auditLog.findFirst({
      where: {
        id: notificationId,
        action: 'IN_APP_NOTIFICATION',
        entityType: 'UserNotification',
        entityId: userId,
      },
    });

    if (!existing) {
      throw new NotFoundException('Không tìm thấy thông báo.');
    }

    const prevMeta = (existing.metadata || {}) as Record<string, unknown>;
    const updated = await this.prisma.auditLog.update({
      where: { id: existing.id },
      data: {
        metadata: {
          ...prevMeta,
          isRead: true,
          readAt: prevMeta.readAt || new Date().toISOString(),
        } as Prisma.InputJsonValue,
      },
    });

    return this.toNotificationItem(updated);
  }

  async markAllAsRead(userId: string): Promise<{ updatedCount: number }> {
    const logs = await this.prisma.auditLog.findMany({
      where: {
        action: 'IN_APP_NOTIFICATION',
        entityType: 'UserNotification',
        entityId: userId,
      },
      orderBy: { createdAt: 'desc' },
      take: 40,
    });

    const unreadLogs = logs.filter((log) => {
      const meta = (log.metadata || {}) as Record<string, unknown>;
      return !meta.isRead;
    });

    const nowIso = new Date().toISOString();
    await Promise.all(
      unreadLogs.map((log) => {
        const prevMeta = (log.metadata || {}) as Record<string, unknown>;
        return this.prisma.auditLog.update({
          where: { id: log.id },
          data: {
            metadata: {
              ...prevMeta,
              isRead: true,
              readAt: nowIso,
            } as Prisma.InputJsonValue,
          },
        });
      }),
    );

    return { updatedCount: unreadLogs.length };
  }

  private renderTemplate(
    text: string,
    vars: {
      parentName: string;
      studentName: string;
      mshs: string;
      className: string;
    },
  ): string {
    return text
      .replace(/\{\{parentName\}\}/g, vars.parentName)
      .replace(/\{\{studentName\}\}/g, vars.studentName)
      .replace(/\{\{mshs\}\}/g, vars.mshs)
      .replace(/\{\{className\}\}/g, vars.className);
  }

  private createSmtpTransporter() {
    const host = process.env.SMTP_HOST;
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;
    if (!host || !user || !pass) return null;

    const port = Number(process.env.SMTP_PORT || 587);
    return nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });
  }

  private getVnDateString(date = new Date()): string {
    return new Date(date.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
  }

  private normalizeDate(dateParam?: string): string {
    if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      return dateParam;
    }
    return this.getVnDateString();
  }

  private extractEndTime(scheduleRule: string | null | undefined): string {
    if (!scheduleRule) return '16:50';
    const match = scheduleRule.match(/-\s*(\d{1,2})[:h](\d{2})/i);
    if (!match) return '16:50';
    return `${match[1].padStart(2, '0')}:${match[2]}`;
  }

  private isAfterBusDeparture(endTime: string): boolean {
    const [h, m] = endTime.split(':').map(Number);
    const mins = (Number.isFinite(h) ? h : 16) * 60 + (Number.isFinite(m) ? m : 50);
    return mins > 16 * 60 + 50;
  }

  async notifyUsers(params: {
    senderId: string;
    senderName: string;
    senderRole: UserRole;
    recipientIds: string[];
    targetRoles: UserRole[];
    title: string;
    message: string;
  }): Promise<number> {
    const uniqueIds = Array.from(new Set(params.recipientIds));
    if (uniqueIds.length === 0) return 0;

    const createdLogs = await Promise.all(
      uniqueIds.map((recipientId) =>
        this.prisma.auditLog.create({
          data: {
            actorId: params.senderId,
            action: 'IN_APP_NOTIFICATION',
            entityType: 'UserNotification',
            entityId: recipientId,
            metadata: {
              title: params.title,
              message: params.message,
              senderName: params.senderName,
              senderRole: params.senderRole,
              targetRoles: params.targetRoles,
              isRead: false,
              readAt: null,
            } as Prisma.InputJsonValue,
          },
        }),
      ),
    );

    for (const log of createdLogs) {
      if (!log.entityId) continue;
      const item = this.toNotificationItem(log);
      this.stream$.next({
        recipientId: log.entityId,
        item,
      });
      this.gateway.emitToUser(log.entityId, item);
    }

    return createdLogs.length;
  }

  async notifyRoles(params: {
    senderId: string;
    senderName: string;
    senderRole: UserRole;
    targetRoles: UserRole[];
    title: string;
    message: string;
  }): Promise<number> {
    const users = await this.prisma.user.findMany({
      where: { isActive: true, role: { in: params.targetRoles } },
      select: { id: true },
    });
    return this.notifyUsers({
      senderId: params.senderId,
      senderName: params.senderName,
      senderRole: params.senderRole,
      recipientIds: users.map((u) => u.id),
      targetRoles: params.targetRoles,
      title: params.title,
      message: params.message,
    });
  }

  private async getTransportStateMaps(date: string) {
    const [handoverLogs, teacherNotifyLogs] = await Promise.all([
      this.prisma.auditLog.findMany({
        where: {
          action: 'TRANSPORT_HANDOVER_STATE',
          entityType: 'StudentTransportDay',
          entityId: { startsWith: `${date}:` },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.auditLog.findMany({
        where: {
          action: 'TRANSPORT_TEACHER_NOTIFIED',
          entityType: 'StudentTransportDay',
          entityId: { startsWith: `${date}:` },
        },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const handoverMap = new Map<
      string,
      { status: TransportHandoverStatus; note: string | null }
    >();
    for (const log of handoverLogs) {
      if (!log.entityId) continue;
      const studentId = log.entityId.slice(date.length + 1);
      const meta = (log.metadata || {}) as Record<string, unknown>;
      const status = (meta.status as TransportHandoverStatus) || 'PENDING';
      const note =
        typeof meta.note === 'string' && meta.note.trim().length > 0
          ? meta.note.trim()
          : null;
      handoverMap.set(studentId, { status, note });
    }

    const teacherNotifyMap = new Map<string, string>();
    for (const log of teacherNotifyLogs) {
      if (!log.entityId) continue;
      const studentId = log.entityId.slice(date.length + 1);
      teacherNotifyMap.set(studentId, log.createdAt.toISOString());
    }

    return { handoverMap, teacherNotifyMap };
  }

  async getTransportRoutes(dateParam?: string): Promise<{
    date: string;
    clubs: { id: string; code: string; name: string }[];
    routes: TransportRouteItem[];
  }> {
    const date = this.normalizeDate(dateParam);
    const [{ handoverMap, teacherNotifyMap }, routes, allClubs] =
      await Promise.all([
        this.getTransportStateMaps(date),
        this.prisma.transportRoute.findMany({
          orderBy: [{ isActive: 'desc' }, { code: 'asc' }],
          include: {
            students: {
              where: { isActive: true },
              orderBy: { fullName: 'asc' },
              include: {
                enrollments: {
                  where: { isActive: true },
                  include: {
                    club: {
                      include: {
                        teachers: {
                          orderBy: { isLead: 'desc' },
                          include: {
                            teacher: { select: { fullName: true } },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        }),
        this.prisma.club.findMany({
          where: { isActive: true },
          orderBy: { name: 'asc' },
          select: { id: true, code: true, name: true },
        }),
      ]);

    const mappedRoutes: TransportRouteItem[] = routes.map((r) => {
      const routeClubSet = new Set<string>();
      const counts = {
        handedOver: 0,
        needsVerification: 0,
        alert: 0,
        pending: 0,
      };

      const students = r.students.map((s) => {
        const clubs: TransportStudentClubInfo[] = s.enrollments.map((e) => {
          routeClubSet.add(e.club.name);
          const endTime = this.extractEndTime(e.club.scheduleRule);
          return {
            clubId: e.club.id,
            clubCode: e.club.code,
            clubName: e.club.name,
            endTime,
            teacherName: e.club.teachers[0]?.teacher.fullName || null,
            afterBusDeparture: this.isAfterBusDeparture(endTime),
          };
        });

        const state = handoverMap.get(s.id);
        const handoverStatus: TransportHandoverStatus =
          state?.status || 'PENDING';
        const handoverNote = state?.note || null;

        if (handoverStatus === 'HANDED_OVER') counts.handedOver += 1;
        else if (handoverStatus === 'NEEDS_VERIFICATION')
          counts.needsVerification += 1;
        else if (handoverStatus === 'ALERT') counts.alert += 1;
        else counts.pending += 1;

        const hasLateClub = clubs.some((c) => c.afterBusDeparture);
        const needsAttention =
          handoverStatus === 'NEEDS_VERIFICATION' ||
          handoverStatus === 'ALERT' ||
          hasLateClub;

        let attentionReason: string | null = null;
        if (handoverStatus === 'ALERT') {
          attentionReason = 'Cảnh báo cần kiểm tra gấp';
        } else if (handoverStatus === 'NEEDS_VERIFICATION') {
          attentionReason = 'Cần xác minh thông tin ra về';
        } else if (hasLateClub) {
          attentionReason = 'CLB kết thúc sau giờ xe chạy (16:50)';
        }

        return {
          id: s.id,
          mshs: s.mshs,
          fullName: s.fullName,
          className: s.className,
          parentName: s.parentName,
          parentPhone: s.parentPhone,
          parentEmail: s.parentEmail,
          clubNames: clubs.map((c) => c.clubName),
          clubs,
          handoverStatus,
          handoverNote,
          needsAttention,
          attentionReason,
          notifiedTeacher: teacherNotifyMap.has(s.id),
        };
      });

      return {
        id: r.id,
        code: r.code,
        name: r.name,
        driverName: r.driverName,
        driverPhone: r.driverPhone,
        monitorName: r.monitorName,
        isActive: r.isActive,
        studentCount: students.length,
        clubNames: Array.from(routeClubSet).sort(),
        handoverCounts: counts,
        students,
      };
    });

    return {
      date,
      clubs: allClubs,
      routes: mappedRoutes,
    };
  }

  async getTransportRouteDetail(routeId: string, dateParam?: string) {
    const data = await this.getTransportRoutes(dateParam);
    const route = data.routes.find((r) => r.id === routeId);
    if (!route) {
      throw new NotFoundException('Không tìm thấy tuyến xe.');
    }
    return {
      date: data.date,
      route,
    };
  }

  async updateRouteHandoverBulk(
    actor: RequestUser,
    routeId: string,
    payload: {
      date?: string;
      status: TransportHandoverStatus;
      note?: string;
    },
  ) {
    const date = this.normalizeDate(payload.date);
    const route = await this.prisma.transportRoute.findUnique({
      where: { id: routeId },
      include: {
        students: { where: { isActive: true }, select: { id: true } },
      },
    });
    if (!route) {
      throw new NotFoundException('Không tìm thấy tuyến xe.');
    }

    const noteText = payload.note?.trim() || null;

    await Promise.all(
      route.students.map((s) =>
        this.prisma.auditLog.create({
          data: {
            actorId: actor.id,
            action: 'TRANSPORT_HANDOVER_STATE',
            entityType: 'StudentTransportDay',
            entityId: `${date}:${s.id}`,
            metadata: {
              status: payload.status,
              note: noteText,
              updatedBy: actor.fullName,
            } as Prisma.InputJsonValue,
          },
        }),
      ),
    );

    if (
      payload.status === 'NEEDS_VERIFICATION' ||
      payload.status === 'ALERT'
    ) {
      const label =
        payload.status === 'ALERT' ? 'Cảnh báo xe tuyến' : 'Cần xác minh xe tuyến';
      await this.notifyRoles({
        senderId: actor.id,
        senderName: actor.fullName,
        senderRole: actor.role as UserRole,
        targetRoles: [
          UserRole.CLUB_ADMIN,
          UserRole.HOMEROOM_TEACHER,
          UserRole.TRANSPORT_STAFF,
        ],
        title: `[${route.code}] ${label}`,
        message: `${actor.fullName} đánh dấu ${route.name} (${date}) trạng thái "${label}"${noteText ? `: ${noteText}` : '.'}`,
      });
    }

    return {
      updatedCount: route.students.length,
      status: payload.status,
    };
  }

  async updateStudentHandover(
    actor: RequestUser,
    studentId: string,
    payload: {
      date?: string;
      status: TransportHandoverStatus;
      note?: string | null;
    },
  ) {
    const date = this.normalizeDate(payload.date);
    const student = await this.prisma.student.findUnique({
      where: { id: studentId },
      include: { defaultRoute: { select: { code: true, name: true } } },
    });
    if (!student) {
      throw new NotFoundException('Không tìm thấy học sinh.');
    }

    const noteText = payload.note?.trim() || null;

    await this.prisma.auditLog.create({
      data: {
        actorId: actor.id,
        action: 'TRANSPORT_HANDOVER_STATE',
        entityType: 'StudentTransportDay',
        entityId: `${date}:${studentId}`,
        metadata: {
          status: payload.status,
          note: noteText,
          updatedBy: actor.fullName,
        } as Prisma.InputJsonValue,
      },
    });

    if (payload.status !== 'PENDING') {
      const statusLabel =
        payload.status === 'HANDED_OVER'
          ? 'Đã bàn giao'
          : payload.status === 'NEEDS_VERIFICATION'
            ? 'Cần xác minh'
            : 'Cảnh báo';
      const routeCode = student.defaultRoute?.code || 'Xe tuyến';
      await this.notifyRoles({
        senderId: actor.id,
        senderName: actor.fullName,
        senderRole: actor.role as UserRole,
        targetRoles: [UserRole.CLUB_ADMIN, UserRole.SUPER_ADMIN],
        title: `[${routeCode}] ${statusLabel}: ${student.fullName} (${student.className})`,
        message: `${actor.fullName} cập nhật trạng thái "${statusLabel}" cho học sinh ${student.fullName} (${student.mshs})${noteText ? `. Ghi chú: ${noteText}` : '.'}`,
      });
    }

    return { updated: true };
  }

  async getAdminTransportOverview(
    dateParam?: string,
    options?: {
      routeId?: string;
      search?: string;
      page?: number;
      pageSize?: number;
    },
  ): Promise<{
    date: string;
    summary: {
      totalStudents: number;
      notifiedCount: number;
      unnotifiedCount: number;
      attentionCount: number;
    };
    routes: { id: string; code: string; name: string }[];
    rows: AdminTransportStudentRow[];
    pagination: {
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
    };
  }> {
    const date = this.normalizeDate(dateParam);
    const [{ handoverMap, teacherNotifyMap }, routes] = await Promise.all([
      this.getTransportStateMaps(date),
      this.prisma.transportRoute.findMany({
        where: { isActive: true },
        orderBy: { code: 'asc' },
        include: {
          students: {
            where: { isActive: true },
            orderBy: { fullName: 'asc' },
            include: {
              enrollments: {
                where: { isActive: true },
                include: {
                  club: {
                    include: {
                      teachers: {
                        orderBy: { isLead: 'desc' },
                        include: {
                          teacher: { select: { fullName: true } },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      }),
    ]);

    const rows: AdminTransportStudentRow[] = [];
    let notifiedCount = 0;
    let attentionCount = 0;

    for (const r of routes) {
      for (const s of r.students) {
        const clubs: TransportStudentClubInfo[] = s.enrollments.map((e) => {
          const endTime = this.extractEndTime(e.club.scheduleRule);
          return {
            clubId: e.club.id,
            clubCode: e.club.code,
            clubName: e.club.name,
            endTime,
            teacherName: e.club.teachers[0]?.teacher.fullName || null,
            afterBusDeparture: this.isAfterBusDeparture(endTime),
          };
        });

        const state = handoverMap.get(s.id);
        const handoverStatus: TransportHandoverStatus =
          state?.status || 'PENDING';
        const notifiedAt = teacherNotifyMap.get(s.id) || null;
        const notifiedTeacher = Boolean(notifiedAt);
        const needsAttention =
          clubs.some((c) => c.afterBusDeparture) ||
          handoverStatus === 'ALERT' ||
          handoverStatus === 'NEEDS_VERIFICATION';

        if (notifiedTeacher) notifiedCount += 1;
        if (needsAttention) attentionCount += 1;

        rows.push({
          studentId: s.id,
          mshs: s.mshs,
          fullName: s.fullName,
          className: s.className,
          routeId: r.id,
          routeCode: r.code,
          routeName: r.name,
          gatherTime: '16:40',
          departureTime: '16:50',
          clubs,
          handoverStatus,
          handoverNote: state?.note || null,
          notifiedTeacher,
          notifiedAt,
          needsAttention,
        });
      }
    }

    const routeFilter = options?.routeId?.trim();
    const searchQuery = options?.search?.trim().toLowerCase() || '';

    const filteredRows = rows.filter((row) => {
      if (routeFilter && routeFilter !== 'ALL' && row.routeId !== routeFilter) {
        return false;
      }
      if (searchQuery) {
        const matchStudent =
          row.fullName.toLowerCase().includes(searchQuery) ||
          row.mshs.toLowerCase().includes(searchQuery) ||
          row.className.toLowerCase().includes(searchQuery) ||
          row.routeCode.toLowerCase().includes(searchQuery) ||
          row.routeName.toLowerCase().includes(searchQuery) ||
          row.clubs.some((c) => c.clubName.toLowerCase().includes(searchQuery));
        if (!matchStudent) return false;
      }
      return true;
    });

    const pageSize = Math.min(Math.max(Number(options?.pageSize) || 10, 1), 100);
    const total = filteredRows.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(Math.max(Number(options?.page) || 1, 1), totalPages);
    const startIndex = (page - 1) * pageSize;
    const pagedRows = filteredRows.slice(startIndex, startIndex + pageSize);

    return {
      date,
      summary: {
        totalStudents: rows.length,
        notifiedCount,
        unnotifiedCount: rows.length - notifiedCount,
        attentionCount,
      },
      routes: routes.map((r) => ({ id: r.id, code: r.code, name: r.name })),
      rows: pagedRows,
      pagination: {
        page,
        pageSize,
        total,
        totalPages,
      },
    };
  }

  async notifyClubTeachersForTransport(
    actor: RequestUser,
    payload: { date?: string; studentIds?: string[] },
  ) {
    const date = this.normalizeDate(payload.date);
    const whereStudent: Prisma.StudentWhereInput = {
      isActive: true,
      defaultRouteId: { not: null },
      ...(payload.studentIds && payload.studentIds.length > 0
        ? { id: { in: payload.studentIds } }
        : {}),
    };

    const students = await this.prisma.student.findMany({
      where: whereStudent,
      include: {
        defaultRoute: true,
        enrollments: {
          where: { isActive: true },
          include: {
            club: {
              include: {
                teachers: { select: { teacherId: true } },
              },
            },
          },
        },
      },
    });

    if (students.length === 0) {
      return { notifiedStudents: 0, notifiedTeachers: 0 };
    }

    // Record teacher notification status for each student
    await Promise.all(
      students.map((s) =>
        this.prisma.auditLog.create({
          data: {
            actorId: actor.id,
            action: 'TRANSPORT_TEACHER_NOTIFIED',
            entityType: 'StudentTransportDay',
            entityId: `${date}:${s.id}`,
            metadata: {
              notifiedBy: actor.fullName,
              routeCode: s.defaultRoute?.code || null,
            } as Prisma.InputJsonValue,
          },
        }),
      ),
    );

    // Group students per club teacher to send clean Socket.IO notifications
    const teacherStudentsMap = new Map<string, string[]>();
    for (const s of students) {
      const label = `${s.fullName} (${s.className} - ${s.defaultRoute?.code || 'Xe tuyến'})`;
      for (const enr of s.enrollments) {
        for (const t of enr.club.teachers) {
          const list = teacherStudentsMap.get(t.teacherId) || [];
          if (!list.includes(label)) list.push(label);
          teacherStudentsMap.set(t.teacherId, list);
        }
      }
    }

    await Promise.all(
      Array.from(teacherStudentsMap.entries()).map(([teacherId, list]) =>
        this.notifyUsers({
          senderId: actor.id,
          senderName: actor.fullName,
          senderRole: actor.role as UserRole,
          recipientIds: [teacherId],
          targetRoles: [UserRole.CLUB_TEACHER],
          title: `Nhắc cho học sinh xe tuyến ra về (${date})`,
          message: `Vui lòng cho ${list.length} học sinh ra về đúng giờ xe tuyến (tập trung 16:40, xe chạy 16:50): ${list.slice(0, 5).join(', ')}${list.length > 5 ? ` và ${list.length - 5} học sinh khác.` : '.'}`,
        }),
      ),
    );

    return {
      notifiedStudents: students.length,
      notifiedTeachers: teacherStudentsMap.size,
    };
  }

  async notifyTransportRoute(
    sender: RequestUser,
    payload: {
      routeId: string;
      subject: string;
      body: string;
      sendEmailToParents?: boolean;
    },
  ) {
    const route = await this.prisma.transportRoute.findUnique({
      where: { id: payload.routeId },
      include: {
        students: {
          where: { isActive: true },
          select: { id: true },
        },
      },
    });

    if (!route) {
      throw new NotFoundException('Không tìm thấy tuyến xe.');
    }

    const title = payload.subject?.trim() || `Thông báo tuyến xe ${route.name}`;
    const message = payload.body?.trim();
    if (!message) {
      throw new BadRequestException('Nội dung thông báo không được để trống.');
    }

    const recipients = await this.prisma.user.findMany({
      where: {
        isActive: true,
        role: {
          in: [
            UserRole.HOMEROOM_TEACHER,
            UserRole.TRANSPORT_STAFF,
            UserRole.CLUB_ADMIN,
          ],
        },
      },
      select: { id: true },
    });

    await Promise.all(
      recipients.map(async (r) => {
        const created = await this.prisma.auditLog.create({
          data: {
            actorId: sender.id,
            action: 'IN_APP_NOTIFICATION',
            entityType: 'UserNotification',
            entityId: r.id,
            metadata: {
              title: `[${route.code}] ${title}`,
              message,
              senderName: sender.fullName,
              senderRole: sender.role,
              targetRoles: [
                UserRole.HOMEROOM_TEACHER,
                UserRole.TRANSPORT_STAFF,
                UserRole.CLUB_ADMIN,
              ],
              isRead: false,
              readAt: null,
            } as Prisma.InputJsonValue,
          },
        });
        const item = this.toNotificationItem(created);
        this.stream$.next({
          recipientId: r.id,
          item,
        });
        this.gateway.emitToUser(r.id, item);
      }),
    );

    let emailCount = 0;
    if (payload.sendEmailToParents !== false && route.students.length > 0) {
      const emailRes = await this.sendParentEmails({
        studentIds: route.students.map((s) => s.id),
        subject: `[${route.name}] ${title}`,
        body: message,
      });
      emailCount = emailRes.total;
    }

    return {
      notifiedStaffCount: recipients.length,
      emailCount,
    };
  }

  async getParentRecipients(): Promise<{
    classes: string[];
    recipients: ParentRecipientItem[];
  }> {
    const students = await this.prisma.student.findMany({
      where: { isActive: true },
      orderBy: [{ className: 'asc' }, { fullName: 'asc' }],
      include: {
        defaultRoute: { select: { name: true } },
        enrollments: {
          where: { isActive: true },
          include: { club: { select: { name: true } } },
        },
      },
    });

    const classes = Array.from(new Set(students.map((s) => s.className))).sort();

    return {
      classes,
      recipients: students.map((s) => ({
        studentId: s.id,
        mshs: s.mshs,
        studentName: s.fullName,
        className: s.className,
        parentName: s.parentName,
        parentPhone: s.parentPhone,
        parentEmail: s.parentEmail,
        clubNames: s.enrollments.map((e) => e.club.name),
        routeName: s.defaultRoute?.name || null,
      })),
    };
  }

  async sendParentEmails(payload: {
    studentIds: string[];
    subject: string;
    body: string;
  }) {
    if (!payload.studentIds || payload.studentIds.length === 0) {
      throw new BadRequestException('Vui lòng chọn ít nhất 1 phụ huynh.');
    }
    const subjectTpl = payload.subject?.trim();
    const bodyTpl = payload.body?.trim();
    if (!subjectTpl || !bodyTpl) {
      throw new BadRequestException('Tiêu đề và nội dung email không được trống.');
    }

    const students = await this.prisma.student.findMany({
      where: { id: { in: payload.studentIds } },
    });

    const brevoApiKey = process.env.BREVO_API_KEY?.trim();
    const transporter = !brevoApiKey ? this.createSmtpTransporter() : null;
    const fromEmail =
      process.env.MAIL_FROM_EMAIL || process.env.SMTP_USER || 'no-reply@school.edu.vn';
    const fromName =
      process.env.MAIL_FROM_NAME || 'Hệ Thống Quản Lý CLB Trường Học';

    let sentCount = 0;
    let unconfiguredCount = 0;
    let failedCount = 0;

    for (const s of students) {
      const vars = {
        parentName: s.parentName,
        studentName: s.fullName,
        mshs: s.mshs,
        className: s.className,
      };
      const finalSubject = this.renderTemplate(subjectTpl, vars);
      const finalBody = this.renderTemplate(bodyTpl, vars);

      if (!s.parentEmail) {
        failedCount += 1;
        await this.prisma.notificationJob.create({
          data: {
            channel: NotificationChannel.EMAIL,
            recipient: `(Chưa có email) - ${s.parentPhone}`,
            recipientName: `${s.parentName} (PH ${s.fullName})`,
            subject: finalSubject,
            body: finalBody,
            status: NotificationStatus.FAILED,
            statusDetail: 'Học sinh chưa có địa chỉ email phụ huynh.',
          },
        });
        continue;
      }

      if (brevoApiKey) {
        try {
          const brevoRes = (await fetch('https://api.brevo.com/v3/smtp/email', {
            method: 'POST',
            headers: {
              accept: 'application/json',
              'content-type': 'application/json',
              'api-key': brevoApiKey,
            },
            body: JSON.stringify({
              sender: { name: fromName, email: fromEmail },
              to: [{ email: s.parentEmail, name: s.parentName }],
              subject: finalSubject,
              textContent: finalBody,
              htmlContent: `<div style="font-family:sans-serif;line-height:1.6;white-space:pre-line">${finalBody.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>`,
            }),
          })) as unknown as {
            ok: boolean;
            status: number;
            json: () => Promise<unknown>;
          };

          const brevoJson = (await brevoRes.json().catch(() => ({}))) as {
            messageId?: string;
            message?: string;
          };

          if (!brevoRes.ok) {
            throw new Error(
              brevoJson.message || `Brevo API error (${brevoRes.status})`,
            );
          }

          sentCount += 1;
          await this.prisma.notificationJob.create({
            data: {
              channel: NotificationChannel.EMAIL,
              recipient: s.parentEmail,
              recipientName: `${s.parentName} (PH ${s.fullName})`,
              subject: finalSubject,
              body: finalBody,
              status: NotificationStatus.SENT,
              statusDetail: 'Đã gửi email qua Brevo.',
              providerMessageId: brevoJson.messageId || null,
              sentAt: new Date(),
            },
          });
        } catch (err) {
          failedCount += 1;
          await this.prisma.notificationJob.create({
            data: {
              channel: NotificationChannel.EMAIL,
              recipient: s.parentEmail,
              recipientName: `${s.parentName} (PH ${s.fullName})`,
              subject: finalSubject,
              body: finalBody,
              status: NotificationStatus.FAILED,
              statusDetail:
                err instanceof Error ? err.message : 'Lỗi gửi Brevo.',
            },
          });
        }
        continue;
      }

      if (!transporter) {
        unconfiguredCount += 1;
        await this.prisma.notificationJob.create({
          data: {
            channel: NotificationChannel.EMAIL,
            recipient: s.parentEmail,
            recipientName: `${s.parentName} (PH ${s.fullName})`,
            subject: finalSubject,
            body: finalBody,
            status: NotificationStatus.UNCONFIGURED,
            statusDetail: 'Đã ghi nhận lịch sử gửi (chưa cấu hình Brevo/SMTP).',
          },
        });
        continue;
      }

      try {
        const info = await transporter.sendMail({
          from: `"${fromName}" <${fromEmail}>`,
          to: s.parentEmail,
          subject: finalSubject,
          text: finalBody,
        });
        sentCount += 1;
        await this.prisma.notificationJob.create({
          data: {
            channel: NotificationChannel.EMAIL,
            recipient: s.parentEmail,
            recipientName: `${s.parentName} (PH ${s.fullName})`,
            subject: finalSubject,
            body: finalBody,
            status: NotificationStatus.SENT,
            statusDetail: 'Đã gửi email thành công.',
            providerMessageId: info.messageId,
            sentAt: new Date(),
          },
        });
      } catch (err) {
        failedCount += 1;
        await this.prisma.notificationJob.create({
          data: {
            channel: NotificationChannel.EMAIL,
            recipient: s.parentEmail,
            recipientName: `${s.parentName} (PH ${s.fullName})`,
            subject: finalSubject,
            body: finalBody,
            status: NotificationStatus.FAILED,
            statusDetail:
              err instanceof Error ? err.message : 'Lỗi gửi SMTP.',
          },
        });
      }
    }

    return {
      total: students.length,
      sentCount,
      unconfiguredCount,
      failedCount,
    };
  }

  async getParentNotificationHistory(): Promise<{
    history: ParentNotificationHistoryItem[];
  }> {
    const jobs = await this.prisma.notificationJob.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return {
      history: jobs.map((j) => ({
        id: j.id,
        recipient: j.recipient,
        recipientName: j.recipientName,
        subject: j.subject,
        body: j.body,
        status: j.status,
        statusDetail: j.statusDetail,
        sentAt: j.sentAt ? j.sentAt.toISOString() : null,
        createdAt: j.createdAt.toISOString(),
      })),
    };
  }
}

