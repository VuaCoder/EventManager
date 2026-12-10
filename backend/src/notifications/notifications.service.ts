import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { NotificationChannel, NotificationStatus, Prisma, UserRole } from '@prisma/client';
import {
  InAppNotificationItem,
  NotificationsListResponse,
  ParentNotificationHistoryItem,
  ParentRecipientItem,
  TransportRouteItem,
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

  async getTransportRoutes(): Promise<{ routes: TransportRouteItem[] }> {
    const routes = await this.prisma.transportRoute.findMany({
      orderBy: [{ isActive: 'desc' }, { code: 'asc' }],
      include: {
        students: {
          where: { isActive: true },
          orderBy: { fullName: 'asc' },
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
    });

    return {
      routes: routes.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        driverName: r.driverName,
        driverPhone: r.driverPhone,
        monitorName: r.monitorName,
        isActive: r.isActive,
        studentCount: r.students.length,
        students: r.students,
      })),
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

