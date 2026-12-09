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
  location: string | null;
  date: string;
  startTime: string;
  endTime: string;
  type: SessionTypeValue;
  status: SessionStatusValue;
  topic: string | null;
  notes: string | null;
}

export interface WeeklyScheduleResponse {
  weekStart: string;
  weekEnd: string;
  clubs: ScheduleClubOption[];
  sessions: ScheduleSessionItem[];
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

