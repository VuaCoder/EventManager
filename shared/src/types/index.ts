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
  clubName: string;
  isEditable: boolean;
  lockState: 'OPEN_TODAY' | 'UNLOCKED_BY_ADMIN' | 'LOCKED_AFTER_24H';
  expiresAt: string;
  unlockedUntil: string | null;
  unlockReason: string | null;
  records: AttendanceStudentRow[];
  unlockRequests: AttendanceUnlockRequestItem[];
}

