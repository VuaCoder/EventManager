import { UserRole } from '../enums';

export interface ApiResponse<T> {
  data: T;
  message?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  role: UserRole;
  isActive: boolean;
}

export interface HealthStatus {
  status: 'ok' | 'degraded';
  service: string;
  timestamp: string;
  database: 'connected' | 'disconnected';
  redis: 'configured' | 'unconfigured';
  mailProvider: 'brevo' | 'unconfigured';
  geminiAi: 'configured' | 'unconfigured';
}

export type AttendanceStatusType = 'PRESENT' | 'ABSENT_EXCUSED' | 'ABSENT_UNEXCUSED' | 'LATE';

export interface AttendanceStudentRow {
  studentId: string;
  mshs: string;
  fullName: string;
  className: string;
  status: AttendanceStatusType;
  teacherNote: string | null;
  proctorComment?: string | null;
  parentRequestReason?: string | null;
  emergencyNotice?: string | null;
  markedAt: string;
  updatedAt: string;
  markedByName?: string | null;
}

export interface AttendanceUnlockRequestItem {
  id: string;
  reason: string;
  requestedByName: string;
  requestedByEmail: string;
  requestedByRole: string;
  createdAt: string;
}

export interface AttendanceSessionDetail {
  id: string;
  date: string;
  clubId: string;
  clubName: string;
  startTime: string;
  endTime: string;
  isEditable: boolean;
  lockState: 'OPEN_TODAY' | 'UNLOCKED_BY_ADMIN' | 'LOCKED_AFTER_24H';
  expiresAt: string;
  unlockedUntil: string | null;
  unlockReason: string | null;
  records: AttendanceStudentRow[];
  unlockRequests: AttendanceUnlockRequestItem[];
}

export type SessionTypeValue = 'REGULAR' | 'MAKEUP';

export type SessionStatusValue = 'SCHEDULED' | 'COMPLETED' | 'CANCELLED';

export interface ScheduleClubOption {
  id: string;
  code: string;
  name: string;
  location: string | null;
}

export interface ScheduleSessionItem {
  id: string;
  clubId: string;
  clubCode: string;
  clubName: string;
  clubDescription: string | null;
  location: string | null;
  ownerName: string | null;
  ownerEmail: string | null;
  participantCount: number;
  isEditable: boolean;
  date: string;
  startTime: string;
  endTime: string;
  type: SessionTypeValue;
  status: SessionStatusValue;
  topic: string | null;
  notes: string | null;
  unlockRequests?: AttendanceUnlockRequestItem[];
}

export interface WeeklyScheduleResponse {
  weekStart: string;
  weekEnd: string;
  clubs: ScheduleClubOption[];
  sessions: ScheduleSessionItem[];
}

export interface MonthlyScheduleResponse {
  month: string;
  monthStart: string;
  monthEnd: string;
  clubs: ScheduleClubOption[];
  sessions: ScheduleSessionItem[];
}

export interface InAppNotificationItem {
  id: string;
  title: string;
  message: string;
  senderName: string;
  senderRole: UserRole;
  targetRoles: UserRole[];
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationsListResponse {
  unreadCount: number;
  items: InAppNotificationItem[];
}

export interface HomeroomStudentClubBadge {
  clubId: string;
  clubCode: string;
  clubName: string;
  scheduleRule: string | null;
  location: string | null;
}

export interface HomeroomStudentItem {
  id: string;
  mshs: string;
  fullName: string;
  className: string;
  parentName: string;
  parentPhone: string;
  clubs: HomeroomStudentClubBadge[];
}

export interface HomeroomScheduleSessionItem {
  id: string;
  clubId: string;
  clubCode: string;
  clubName: string;
  location: string | null;
  date: string;
  startTime: string;
  endTime: string;
  topic: string | null;
  classStudents: {
    id: string;
    mshs: string;
    fullName: string;
    className: string;
  }[];
}

export interface HomeroomAbsenceTargetItem {
  studentId: string;
  mshs: string;
  fullName: string;
  className: string;
  sessionId: string;
  clubId: string;
  clubName: string;
  date: string;
  startTime: string;
  endTime: string;
  status: AttendanceStatusType;
  parentRequestReason: string | null;
}

export interface PendingMakeupSessionItem {
  id: string;
  clubId: string;
  clubCode: string;
  clubName: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string;
  teacherName: string | null;
  reason: string;
}

export type AbsenceWarningSeverity = 'CRITICAL' | 'WARNING' | 'WATCH';

export interface AbsenceWarningRow {
  alertId: string | null;
  studentId: string;
  mshs: string;
  fullName: string;
  className: string;
  parentName: string | null;
  parentPhone: string | null;
  parentEmail: string | null;
  clubId: string;
  clubCode: string;
  clubName: string;
  validSessionsCount: number;
  excusedCount: number;
  unexcusedCount: number;
  consecutiveAbsences: number;
  totalAbsences: number;
  severity: AbsenceWarningSeverity;
  status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
  resolvedNote: string | null;
}

export interface ClubAdminDashboardStats {
  activeClubsCount: number;
  totalStudentsCount: number;
  totalSessionsCount: number;
  pendingMakeupCount: number;
  busStudentsCount: number;
  avgAttendanceRate: number;
  absentTwoPlusCount: number;
  attendanceBreakdown: {
    PRESENT: number;
    LATE: number;
    ABSENT_EXCUSED: number;
    ABSENT_UNEXCUSED: number;
  };
  clubStats: {
    id: string;
    code: string;
    name: string;
    studentCount: number;
    sessionCount: number;
  }[];
  pendingMakeupSessions: PendingMakeupSessionItem[];
  tasks: DashboardTaskItem[];
}

export interface DashboardTaskItem {
  id: string;
  title: string;
  subtitle: string;
  dueDate: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  href: string;
}

export interface ClubTeacherMember {
  assignmentId: string;
  teacherId: string;
  fullName: string;
  email: string;
  isLead: boolean;
}

export interface ClubTeacherClubGroup {
  clubId: string;
  clubCode: string;
  clubName: string;
  location: string | null;
  teachers: ClubTeacherMember[];
}

export interface ClubTeacherOption {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
}

export interface ClubReportRow {
  clubId: string;
  code: string;
  name: string;
  memberCount: number;
  sessionCount: number;
  completedCount: number;
  attendanceRate: number;
}

export interface ClubMediaPostItem {
  id: string;
  title: string;
  content: string;
  imageUrl: string | null;
  status: string;
  clubId: string | null;
  clubName: string | null;
  authorName: string;
  publishedAt: string | null;
  createdAt: string;
}

export interface CalendarClubItem {
  id: string;
  code: string;
  name: string;
  scheduleRule: string | null;
}

export interface CalendarSessionItem {
  id: string;
  date: string;
  clubId: string;
  clubName: string;
  startTime: string;
  endTime: string;
  topic: string | null;
  isEditable: boolean;
  lockState: 'OPEN_TODAY' | 'UNLOCKED_BY_ADMIN' | 'LOCKED_AFTER_24H';
  studentCount: number;
}

export interface ClubListItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
  scheduleRule: string | null;
  location: string | null;
  maxCapacity: number;
  isActive: boolean;
  studentCount: number;
  teacherCount: number;
  sessionCount: number;
  attendanceRate: number;
  leadTeacherName: string | null;
}

export interface ClubDetailResponse {
  club: ClubListItem & {
    teachers: {
      id: string;
      fullName: string;
      email: string;
      role: UserRole;
      isLead: boolean;
    }[];
  };
  students: {
    id: string;
    mshs: string;
    fullName: string;
    className: string;
    parentName: string;
    parentPhone: string;
    parentEmail: string | null;
    enrolledAt: string;
  }[];
  sessions: {
    id: string;
    date: string;
    startTime: string;
    endTime: string;
    type: SessionTypeValue;
    status: SessionStatusValue;
    topic: string | null;
    presentCount: number;
    absentCount: number;
    totalMarked: number;
  }[];
  attendanceRecords: {
    sessionId: string;
    date: string;
    topic: string | null;
    studentId: string;
    mshs: string;
    fullName: string;
    className: string;
    status: AttendanceStatusType;
    teacherNote: string | null;
  }[];
  mediaPosts: ClubMediaPostItem[];
  stats: {
    totalStudents: number;
    totalSessions: number;
    completedSessions: number;
    attendanceRate: number;
    presentCount: number;
    lateCount: number;
    absentExcusedCount: number;
    absentUnexcusedCount: number;
  };
}

export type TransportHandoverStatus =
  | 'PENDING'
  | 'HANDED_OVER'
  | 'NEEDS_VERIFICATION'
  | 'ALERT';

export interface TransportStudentClubInfo {
  clubId: string;
  clubCode: string;
  clubName: string;
  endTime: string;
  teacherName: string | null;
  afterBusDeparture: boolean;
}

export interface TransportRouteStudentItem {
  id: string;
  mshs: string;
  fullName: string;
  className: string;
  parentName: string;
  parentPhone: string;
  parentEmail: string | null;
  clubNames: string[];
  clubs: TransportStudentClubInfo[];
  handoverStatus: TransportHandoverStatus;
  handoverNote: string | null;
  needsAttention: boolean;
  attentionReason: string | null;
  notifiedTeacher: boolean;
}

export interface TransportRouteItem {
  id: string;
  code: string;
  name: string;
  driverName: string | null;
  driverPhone: string | null;
  monitorName: string | null;
  isActive: boolean;
  studentCount: number;
  clubNames: string[];
  handoverCounts: {
    handedOver: number;
    needsVerification: number;
    alert: number;
    pending: number;
  };
  students: TransportRouteStudentItem[];
}

export interface AdminTransportStudentRow {
  studentId: string;
  mshs: string;
  fullName: string;
  className: string;
  routeId: string;
  routeCode: string;
  routeName: string;
  gatherTime: string;
  departureTime: string;
  clubs: TransportStudentClubInfo[];
  handoverStatus: TransportHandoverStatus;
  handoverNote: string | null;
  notifiedTeacher: boolean;
  notifiedAt: string | null;
  needsAttention: boolean;
}

export interface ParentRecipientItem {
  studentId: string;
  mshs: string;
  studentName: string;
  className: string;
  parentName: string;
  parentPhone: string;
  parentEmail: string | null;
  clubNames: string[];
  routeName: string | null;
}

export interface ParentNotificationHistoryItem {
  id: string;
  recipient: string;
  recipientName: string | null;
  subject: string;
  body: string;
  status: 'QUEUED' | 'SENT' | 'FAILED' | 'UNCONFIGURED';
  statusDetail: string | null;
  sentAt: string | null;
  createdAt: string;
}


