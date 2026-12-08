export enum UserRole {
  SUPER_ADMIN = 'SUPER_ADMIN',
  CLUB_ADMIN = 'CLUB_ADMIN',
  CLUB_TEACHER = 'CLUB_TEACHER',
  HOMEROOM_TEACHER = 'HOMEROOM_TEACHER',
  TRANSPORT_STAFF = 'TRANSPORT_STAFF',
  MEDIA_STAFF = 'MEDIA_STAFF',
}

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  [UserRole.SUPER_ADMIN]: 'Quản trị hệ thống',
  [UserRole.CLUB_ADMIN]: 'Quản trị CLB',
  [UserRole.CLUB_TEACHER]: 'Giáo viên CLB',
  [UserRole.HOMEROOM_TEACHER]: 'Giáo viên chủ nhiệm',
  [UserRole.TRANSPORT_STAFF]: 'Điều phối xe tuyến',
  [UserRole.MEDIA_STAFF]: 'Truyền thông & Duyệt bài',
};

export enum SessionType {
  REGULAR = 'REGULAR',
  MAKEUP = 'MAKEUP',
}

export enum SessionStatus {
  SCHEDULED = 'SCHEDULED',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export enum AttendanceStatus {
  PRESENT = 'PRESENT',
  ABSENT_EXCUSED = 'ABSENT_EXCUSED',
  ABSENT_UNEXCUSED = 'ABSENT_UNEXCUSED',
  LATE = 'LATE',
}

export enum AlertSeverity {
  WARNING = 'WARNING',
  CRITICAL = 'CRITICAL',
}

export enum AlertStatus {
  OPEN = 'OPEN',
  ACKNOWLEDGED = 'ACKNOWLEDGED',
  RESOLVED = 'RESOLVED',
}

export enum DismissalMethod {
  BUS_ROUTE = 'BUS_ROUTE',
  PARENT_PICKUP = 'PARENT_PICKUP',
  SELF_DISMISS = 'SELF_DISMISS',
}

export enum DismissalChangeStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

export enum HandoverStatus {
  PENDING = 'PENDING',
  CONFIRMED = 'CONFIRMED',
}

export enum NotificationChannel {
  EMAIL = 'EMAIL',
  SMS = 'SMS',
}

export enum NotificationStatus {
  QUEUED = 'QUEUED',
  SENT = 'SENT',
  FAILED = 'FAILED',
  UNCONFIGURED = 'UNCONFIGURED',
}

export enum MediaPostStatus {
  DRAFT = 'DRAFT',
  PENDING_APPROVAL = 'PENDING_APPROVAL',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  PUBLISHED = 'PUBLISHED',
}

