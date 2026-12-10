'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { notification } from 'antd';
import {
  AttendanceSessionDetail,
  AttendanceStatusType,
  AttendanceStudentRow,
  AuthUser,
  CalendarClubItem,
  CalendarSessionItem,
  USER_ROLE_LABELS,
} from '@scms/shared';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileCheck2,
  Loader2,
  Lock,
  Plus,
  Search,
  Send,
  ShieldAlert,
  Unlock,
  UploadCloud,
  User,
  X,
} from 'lucide-react';
import DashboardShell from '@/components/DashboardShell';
import { fetchWithAuth } from '@/lib/api';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

const ALLOWED_ROLES = new Set([
  'SUPER_ADMIN',
  'CLUB_ADMIN',
  'CLUB_TEACHER',
  'HOMEROOM_TEACHER',
]);

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function getTodayVnDate(): string {
  return new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
}

function getMonthGrid(monthStr: string): Array<{ date: string | null; dayNum: number | null }> {
  const [year, month] = monthStr.split('-').map(Number);
  const firstDay = new Date(Date.UTC(year, month - 1, 1));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  // Monday = 0 ... Sunday = 6
  const startOffset = (firstDay.getUTCDay() + 6) % 7;

  const cells: Array<{ date: string | null; dayNum: number | null }> = [];
  for (let i = 0; i < startOffset; i += 1) {
    cells.push({ date: null, dayNum: null });
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    const date = `${monthStr}-${String(d).padStart(2, '0')}`;
    cells.push({ date, dayNum: d });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ date: null, dayNum: null });
  }
  return cells;
}

function shiftMonth(monthStr: string, delta: number): string {
  const [y, m] = monthStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthStr: string): string {
  const [y, m] = monthStr.split('-').map(Number);
  return `Tháng ${m}, ${y}`;
}

function LazySpinner({ label = 'Đang tải dữ liệu...' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-3xl border border-black/10 bg-white py-16 text-center shadow-2xs dark:border-white/10 dark:bg-[#161B22]">
      <Loader2 className="h-7 w-7 animate-spin text-[#F37021]" />
      <p className="mt-3 text-xs font-semibold text-black/55 dark:text-white/55">
        {label}
      </p>
    </div>
  );
}

function AttendanceContent({ user }: { user: AuthUser }) {
  const router = useRouter();

  const todayVn = useMemo(() => getTodayVnDate(), []);
  const [currentMonth, setCurrentMonth] = useState<string>(() => todayVn.slice(0, 7));
  const [clubs, setClubs] = useState<CalendarClubItem[]>([]);
  const [calendarSessions, setCalendarSessions] = useState<CalendarSessionItem[]>([]);
  const [loadingCalendar, setLoadingCalendar] = useState(false);

  const [activeSession, setActiveSession] = useState<AttendanceSessionDetail | null>(null);
  const [loadingSession, setLoadingSession] = useState(false);
  const [isDirectSessionMode, setIsDirectSessionMode] = useState(false);

  const [searchExpanded, setSearchExpanded] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dirtyStudentIds, setDirtyStudentIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [originalRecords, setOriginalRecords] = useState<AttendanceStudentRow[]>(
    [],
  );
  const [savingBatch, setSavingBatch] = useState(false);
  const [visibleCount, setVisibleCount] = useState(20);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);

  const [unlockReasonInput, setUnlockReasonInput] = useState('');
  const [submittingUnlock, setSubmittingUnlock] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const detailSectionRef = useRef<HTMLDivElement>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const [notifyApi, contextHolder] = notification.useNotification();

  const isAdminRole =
    user?.role === 'SUPER_ADMIN' || user?.role === 'CLUB_ADMIN';
  const hasAttendanceRole = Boolean(user && ALLOWED_ROLES.has(user.role));

  // Auth is managed by DashboardShell

  const loadCalendar = useCallback(
    async (monthStr: string) => {
      if (!hasAttendanceRole) return;
      setLoadingCalendar(true);
      try {
        const res = await fetchWithAuth(
          `/attendance/calendar?month=${encodeURIComponent(monthStr)}`,
        );
        if (!res.ok) {
          throw new Error('Không thể tải lịch điểm danh.');
        }
        const data = (await res.json()) as {
          clubs?: CalendarClubItem[];
          sessions?: CalendarSessionItem[];
        };
        setClubs(data.clubs || []);
        setCalendarSessions(data.sessions || []);
      } catch (err) {
        notifyApi.error({
          title: 'Lỗi tải lịch',
          description:
            err instanceof Error ? err.message : 'Vui lòng thử lại sau.',
          placement: 'topRight',
        });
      } finally {
        setLoadingCalendar(false);
      }
    },
    [hasAttendanceRole, notifyApi],
  );

  useEffect(() => {
    if (hasAttendanceRole) {
      loadCalendar(currentMonth);
    }
  }, [hasAttendanceRole, currentMonth, loadCalendar]);

  const openSession = useCallback(async (dateStr: string, clubId?: string) => {
    setLoadingSession(true);
    try {
      const params = new URLSearchParams({ date: dateStr });
      if (clubId) params.set('clubId', clubId);
      const res = await fetchWithAuth(
        `/attendance/session?${params.toString()}`,
      );
      const data = (await res.json()) as {
        session?: AttendanceSessionDetail;
        message?: string;
      };
      if (!res.ok || !data.session) {
        throw new Error(data.message || 'Không thể mở danh sách lớp.');
      }
      setActiveSession(data.session);
      setOriginalRecords(data.session.records);
      setDirtyStudentIds(new Set());
      setVisibleCount(20);
      setSearchQuery('');
      setSearchExpanded(false);
      loadCalendar(dateStr.slice(0, 7));
      setTimeout(() => {
        detailSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } catch (err) {
      notifyApi.error({
        title: 'Không mở được lớp học',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setLoadingSession(false);
    }
  }, [loadCalendar, notifyApi]);

  const openSessionById = useCallback(async (sessionId: string) => {
    setLoadingSession(true);
    try {
      const res = await fetchWithAuth(`/attendance/sessions/${sessionId}`);
      const data = (await res.json()) as {
        session?: AttendanceSessionDetail;
        message?: string;
      };
      if (!res.ok || !data.session) {
        throw new Error(data.message || 'Không thể mở danh sách lớp.');
      }
      setActiveSession(data.session);
      setOriginalRecords(data.session.records);
      setDirtyStudentIds(new Set());
      setVisibleCount(20);
      setSearchQuery('');
      setSearchExpanded(false);
    } catch (err) {
      notifyApi.error({
        title: 'Không mở được lớp học',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setLoadingSession(false);
    }
  }, [notifyApi]);

  const deepLinkedRef = useRef(false);
  useEffect(() => {
    if (!hasAttendanceRole || deepLinkedRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const sessionIdParam = params.get('sessionId');
    const dateParam = params.get('date');
    const clubIdParam = params.get('clubId') || undefined;

    if (sessionIdParam) {
      deepLinkedRef.current = true;
      setIsDirectSessionMode(true);
      openSessionById(sessionIdParam);
      return;
    }

    if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      deepLinkedRef.current = true;
      setIsDirectSessionMode(true);
      setCurrentMonth(dateParam.slice(0, 7));
      openSession(dateParam, clubIdParam);
    }
  }, [hasAttendanceRole, openSession, openSessionById]);

  const handleUploadFile = async (file: File) => {
    if (!activeSession) return;
    if (!activeSession.isEditable) {
      notifyApi.warning({
        title: 'Buổi điểm danh đã khóa',
        description:
          'Buổi điểm danh đã quá 24 giờ. Vui lòng gửi yêu cầu mở khóa tới Quản trị viên.',
        placement: 'topRight',
      });
      return;
    }

    const ext = file.name.toLowerCase().split('.').pop();
    if (ext !== 'csv' && ext !== 'xlsx') {
      notifyApi.error({
        title: 'Định dạng không hỗ trợ',
        description: 'Vui lòng chọn file danh sách học sinh định dạng .csv hoặc .xlsx.',
        placement: 'topRight',
      });
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch(
        `${API_BASE_URL}/attendance/sessions/${activeSession.id}/upload`,
        {
          method: 'POST',
          credentials: 'include',
          body: formData,
        },
      );
      const data = (await res.json()) as {
        session?: AttendanceSessionDetail;
        message?: string;
      };
      if (!res.ok || !data.session) {
        throw new Error(data.message || 'Tải danh sách lên thất bại.');
      }

      setActiveSession(data.session);
      setOriginalRecords(data.session.records);
      setDirtyStudentIds(new Set());
      setVisibleCount(20);
      loadCalendar(currentMonth);
      notifyApi.success({
        title: 'Nhập danh sách thành công',
        description: data.message || 'Đã cập nhật danh sách học sinh.',
        placement: 'topRight',
      });
    } catch (err) {
      notifyApi.error({
        title: 'Upload danh sách thất bại',
        description:
          err instanceof Error ? err.message : 'Vui lòng kiểm tra lại cấu trúc file.',
        placement: 'topRight',
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const syncDirtyFlag = (updatedRow: AttendanceStudentRow) => {
    const orig = originalRecords.find(
      (r) => r.studentId === updatedRow.studentId,
    );
    const isSame =
      orig &&
      orig.status === updatedRow.status &&
      (orig.teacherNote || '') === (updatedRow.teacherNote || '') &&
      (orig.proctorComment || '') === (updatedRow.proctorComment || '') &&
      (orig.parentRequestReason || '') ===
        (updatedRow.parentRequestReason || '') &&
      (orig.emergencyNotice || '') === (updatedRow.emergencyNotice || '');

    setDirtyStudentIds((prev) => {
      const next = new Set(prev);
      if (isSame) next.delete(updatedRow.studentId);
      else next.add(updatedRow.studentId);
      return next;
    });
  };

  const canEvaluateToday = Boolean(
    activeSession?.isEditable && activeSession?.date === todayVn,
  );

  const handleStatusChange = (
    row: AttendanceStudentRow,
    nextStatus: AttendanceStatusType,
  ) => {
    if (!activeSession?.isEditable) return;
    const nextRow: AttendanceStudentRow = { ...row, status: nextStatus };

    setActiveSession((prev) =>
      prev
        ? {
            ...prev,
            records: prev.records.map((item) =>
              item.studentId === row.studentId ? nextRow : item,
            ),
          }
        : prev,
    );
    syncDirtyFlag(nextRow);
  };

  const handleFieldChange = (
    studentId: string,
    field:
      | 'teacherNote'
      | 'proctorComment'
      | 'parentRequestReason'
      | 'emergencyNotice',
    value: string,
  ) => {
    const isAdminOnlyField = field !== 'teacherNote';
    if (isAdminOnlyField && !isAdminRole) return;
    if (!isAdminOnlyField && !canEvaluateToday) return;
    if (!activeSession) return;
    const current = activeSession.records.find(
      (item) => item.studentId === studentId,
    );
    if (!current) return;
    const nextRow: AttendanceStudentRow = { ...current, [field]: value };

    setActiveSession((prev) =>
      prev
        ? {
            ...prev,
            records: prev.records.map((item) =>
              item.studentId === studentId ? nextRow : item,
            ),
          }
        : prev,
    );
    syncDirtyFlag(nextRow);
  };

  const handleDiscardChanges = () => {
    if (!activeSession) return;
    setActiveSession((prev) =>
      prev ? { ...prev, records: originalRecords } : prev,
    );
    setDirtyStudentIds(new Set());
  };

  const handleSaveBatch = async () => {
    if (!activeSession || !activeSession.isEditable || dirtyStudentIds.size === 0) {
      return;
    }
    setSavingBatch(true);
    try {
      const changedRows = activeSession.records.filter((r) =>
        dirtyStudentIds.has(r.studentId),
      );
      const updatedMap = new Map<string, AttendanceStudentRow>();

      await Promise.all(
        changedRows.map(async (row) => {
          const res = await fetchWithAuth(
            `/attendance/sessions/${activeSession.id}/records/${row.studentId}`,
            {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                status: row.status,
                ...(canEvaluateToday
                  ? { teacherNote: row.teacherNote ?? '' }
                  : {}),
                ...(isAdminRole && activeSession.isEditable
                  ? {
                      proctorComment: row.proctorComment ?? '',
                      parentRequestReason: row.parentRequestReason ?? '',
                      emergencyNotice: row.emergencyNotice ?? '',
                    }
                  : {}),
              }),
            },
          );
          const data = (await res.json()) as {
            record?: AttendanceStudentRow;
            message?: string;
          };
          if (!res.ok || !data.record) {
            throw new Error(data.message || 'Lưu điểm danh thất bại.');
          }
          updatedMap.set(row.studentId, data.record);
        }),
      );

      const mergedRecords = activeSession.records.map(
        (item) => updatedMap.get(item.studentId) || item,
      );
      setActiveSession((prev) =>
        prev ? { ...prev, records: mergedRecords } : prev,
      );
      setOriginalRecords(mergedRecords);
      setDirtyStudentIds(new Set());
      notifyApi.success({
        title: 'Đã lưu điểm danh',
        description: `Đã cập nhật ${changedRows.length} học sinh lên hệ thống.`,
        placement: 'topRight',
      });
    } catch (err) {
      notifyApi.error({
        title: 'Chưa lưu được thay đổi',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setSavingBatch(false);
    }
  };

  const handleRequestUnlock = async () => {
    if (!activeSession || unlockReasonInput.trim().length < 5) {
      notifyApi.warning({
        title: 'Thiếu lý do mở khóa',
        description: 'Vui lòng nhập lý do tối thiểu 5 ký tự để gửi Admin.',
        placement: 'topRight',
      });
      return;
    }

    setSubmittingUnlock(true);
    try {
      const res = await fetch(
        `${API_BASE_URL}/attendance/sessions/${activeSession.id}/unlock-request`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ reason: unlockReasonInput.trim() }),
        },
      );
      const data = (await res.json()) as {
        session?: AttendanceSessionDetail;
        message?: string;
      };
      if (!res.ok || !data.session) {
        throw new Error(data.message || 'Gửi yêu cầu thất bại.');
      }
      setActiveSession(data.session);
      setUnlockReasonInput('');
      notifyApi.success({
        title: 'Đã gửi yêu cầu mở khóa',
        description:
          data.message || 'Audit log đã được gửi tới SUPER_ADMIN / CLUB_ADMIN.',
        placement: 'topRight',
      });
    } catch (err) {
      notifyApi.error({
        title: 'Gửi yêu cầu thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setSubmittingUnlock(false);
    }
  };

  const handleAdminUnlock = async (customReason?: string) => {
    if (!activeSession) return;
    const reason = (customReason || unlockReasonInput).trim();
    if (reason.length < 5) {
      notifyApi.warning({
        title: 'Thiếu lý do mở khóa',
        description: 'Vui lòng nhập lý do mở khóa (tối thiểu 5 ký tự) để lưu AuditLog.',
        placement: 'topRight',
      });
      return;
    }

    setSubmittingUnlock(true);
    try {
      const res = await fetch(
        `${API_BASE_URL}/attendance/sessions/${activeSession.id}/unlock`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ reason }),
        },
      );
      const data = (await res.json()) as {
        session?: AttendanceSessionDetail;
        message?: string;
      };
      if (!res.ok || !data.session) {
        throw new Error(data.message || 'Mở khóa thất bại.');
      }
      setActiveSession(data.session);
      setUnlockReasonInput('');
      loadCalendar(currentMonth);
      notifyApi.success({
        title: 'Đã mở khóa buổi điểm danh',
        description:
          data.message || 'Buổi điểm danh đã mở lại thêm 24 giờ.',
        placement: 'topRight',
      });
    } catch (err) {
      notifyApi.error({
        title: 'Mở khóa thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setSubmittingUnlock(false);
    }
  };

  const monthCells = useMemo(() => getMonthGrid(currentMonth), [currentMonth]);

  const sessionsByDate = useMemo(() => {
    const map: Record<string, CalendarSessionItem[]> = {};
    for (const s of calendarSessions) {
      if (!map[s.date]) map[s.date] = [];
      map[s.date].push(s);
    }
    return map;
  }, [calendarSessions]);

  const filteredRecords = useMemo(() => {
    if (!activeSession) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeSession.records;
    return activeSession.records.filter(
      (r) =>
        r.mshs.toLowerCase().includes(q) ||
        r.fullName.toLowerCase().includes(q) ||
        r.className.toLowerCase().includes(q),
    );
  }, [activeSession, searchQuery]);

  const visibleRecords = useMemo(
    () => filteredRecords.slice(0, visibleCount),
    [filteredRecords, visibleCount],
  );

  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => prev + 20);
        }
      },
      { rootMargin: '120px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [filteredRecords.length, visibleCount]);

  useEffect(() => {
    if (dirtyStudentIds.size === 0) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [dirtyStudentIds.size]);

  const handleBackClick = (e: React.MouseEvent) => {
    if (dirtyStudentIds.size > 0) {
      e.preventDefault();
      setLeaveConfirmOpen(true);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      {contextHolder}

      <h1 className="font-display text-2xl font-extrabold tracking-tight">
        Điểm Danh Học Sinh
      </h1>

      <div>
        {!hasAttendanceRole ? (
          <div className="mx-auto max-w-lg rounded-3xl border border-amber-200 bg-amber-50 p-10 text-center dark:border-amber-500/30 dark:bg-amber-950/30">
            <ShieldAlert className="mx-auto h-10 w-10 text-amber-600" />
            <h2 className="mt-3 font-display text-lg font-bold text-amber-950 dark:text-amber-200">
              Chưa được cấp quyền điểm danh
            </h2>
            <p className="mt-2 text-sm text-amber-900/80 dark:text-amber-200/80">
              Vai trò hiện tại của bạn là{' '}
              <strong>{USER_ROLE_LABELS[user.role]}</strong>. Chức năng này dành cho Giáo viên CLB, Giáo viên chủ nhiệm và Quản lý CLB.
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Lịch các buổi học / CLB (ẩn khi mở trực tiếp từ Lịch trình) */}
            {!isDirectSessionMode && (
            <section className="rounded-3xl border border-black/10 bg-white p-5 shadow-2xs dark:border-white/10 dark:bg-[#161B22] sm:p-6">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-lg font-bold capitalize">
                  {formatMonthLabel(currentMonth)}
                </h2>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCurrentMonth((m) => shiftMonth(m, -1))}
                    aria-label="Tháng trước"
                    className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-black/15 bg-white text-[#0B0D12] transition hover:border-black/35"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentMonth(todayVn.slice(0, 7))}
                    className="cursor-pointer rounded-xl border border-black/15 bg-[#FAF9F7] px-3.5 py-2 text-xs font-semibold text-[#0B0D12] transition hover:border-[#F37021] hover:text-[#F37021]"
                  >
                    Hôm nay
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentMonth((m) => shiftMonth(m, 1))}
                    aria-label="Tháng sau"
                    className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-black/15 bg-white text-[#0B0D12] transition hover:border-black/35"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {loadingCalendar ? (
                <LazySpinner label="Đang tải lịch..." />
              ) : (
                <>
                  <div className="grid grid-cols-7 gap-2 pb-2 text-center text-xs font-bold uppercase tracking-wider text-black/50">
                    {WEEKDAYS.map((day) => (
                      <div key={day}>{day}</div>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-2">
                    {monthCells.map((cell, idx) => {
                      if (!cell.date || !cell.dayNum) {
                        return (
                          <div
                            key={`empty-${idx}`}
                            className="min-h-[104px] rounded-2xl bg-[#FAF9F7]/60"
                          />
                        );
                      }

                      const daySessions = sessionsByDate[cell.date] || [];
                      const isToday = cell.date === todayVn;
                      const isSelectedDate = activeSession?.date === cell.date;

                      return (
                        <div
                          key={cell.date}
                          className={`flex min-h-[112px] flex-col justify-between rounded-2xl border p-2.5 transition ${
                            isSelectedDate
                              ? 'border-[#F37021] bg-orange-50/35'
                              : isToday
                              ? 'border-[#0B0D12]/35 bg-[#FAF9F7]'
                              : 'border-black/10 bg-white hover:border-black/25'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span
                              className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                                isToday
                                  ? 'bg-[#F37021] text-white'
                                  : 'text-[#0B0D12]'
                              }`}
                            >
                              {cell.dayNum}
                            </span>

                            {isAdminRole && daySessions.length === 0 && cell.date >= todayVn && (
                              <button
                                type="button"
                                onClick={() => openSession(cell.date!, clubs[0]?.id)}
                                title="Mở điểm danh ngày này"
                                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg text-black/35 transition hover:bg-[#F37021]/10 hover:text-[#F37021]"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>

                          <div className="mt-2 space-y-1.5">
                            {daySessions.map((item) => {
                              const isActiveItem = activeSession?.id === item.id;
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => openSession(item.date, item.clubId)}
                                  className={`w-full cursor-pointer rounded-xl px-2 py-1.5 text-left transition ${
                                    isActiveItem
                                      ? 'bg-[#0B0D12] text-white'
                                      : item.isEditable
                                      ? 'bg-orange-50 text-[#0B0D12] hover:bg-orange-100'
                                      : 'bg-black/[0.05] text-black/75 hover:bg-black/10'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1 text-[10px] font-bold opacity-80">
                                    <span>
                                      {item.startTime}–{item.endTime}
                                    </span>
                                    {!item.isEditable && (
                                      <Lock className="h-2.5 w-2.5 shrink-0" />
                                    )}
                                  </div>
                                  <div className="mt-0.5 truncate text-[11px] font-bold">
                                    {item.clubName}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </section>
            )}

            {/* Chi tiết buổi học khi bấm vào ô lịch */}
            {(loadingSession || activeSession) && (
              <div ref={detailSectionRef} className="space-y-6">
                {loadingSession ? (
                  <LazySpinner label="Đang tải danh sách học sinh..." />
                ) : activeSession ? (
                  <>
                    {/* Header gọn của buổi học cùng hàng với nút tìm kiếm */}
                    <div className="flex flex-wrap items-center justify-between gap-3 px-1">
                      <h3 className="font-display text-lg font-bold">
                        {activeSession.clubName}
                      </h3>

                      {activeSession.records.length > 0 && (
                        <div
                          className={`flex items-center overflow-hidden rounded-xl border transition-all duration-300 ${
                            searchExpanded
                              ? 'w-72 border-[#0B0D12] bg-white px-3.5 py-2 shadow-xs dark:border-white/30 dark:bg-[#161B22]'
                              : 'w-10 cursor-pointer border-black/20 bg-white p-2.5 hover:border-[#0B0D12] dark:border-white/15 dark:bg-[#161B22] dark:hover:border-white/40'
                          }`}
                          onClick={() => {
                            if (!searchExpanded) {
                              setSearchExpanded(true);
                              setTimeout(() => searchInputRef.current?.focus(), 60);
                            }
                          }}
                        >
                          <Search className="h-4 w-4 shrink-0 text-[#0B0D12] dark:text-white" />
                          {searchExpanded && (
                            <>
                              <input
                                ref={searchInputRef}
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Tìm MSHS, họ tên..."
                                className="ml-2.5 w-full bg-transparent text-xs font-medium text-[#0B0D12] placeholder:text-black/50 outline-none dark:text-white dark:placeholder:text-white/45"
                              />
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSearchQuery('');
                                  setSearchExpanded(false);
                                }}
                                aria-label="Đóng tìm kiếm"
                                className="ml-1.5 cursor-pointer text-black/50 hover:text-[#0B0D12] dark:text-white/50 dark:hover:text-white"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Khung Upload Drag & Drop (.csv / .xlsx) chỉ dành cho Admin khi buổi còn mở */}
                    {isAdminRole && activeSession.isEditable && (
                      <section
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDragActive(true);
                        }}
                        onDragLeave={() => setDragActive(false)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setDragActive(false);
                          const file = e.dataTransfer.files?.[0];
                          if (file) handleUploadFile(file);
                        }}
                        onClick={() => fileInputRef.current?.click()}
                        className={`cursor-pointer rounded-3xl border-2 border-dashed p-8 text-center transition ${
                          dragActive
                            ? 'border-[#F37021] bg-[#F37021]/5'
                            : 'border-black/15 bg-white hover:border-[#F37021]/60 dark:border-white/15 dark:bg-[#161B22]'
                        }`}
                      >
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".csv,.xlsx"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleUploadFile(file);
                          }}
                        />
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F37021]/10 text-[#F37021]">
                          <UploadCloud className="h-6 w-6" />
                        </div>
                        <p className="mt-3 font-display text-base font-bold">
                          {uploading
                            ? 'Đang nhập danh sách học sinh...'
                            : 'Kéo thả file (.csv / .xlsx) vào đây hoặc bấm để chọn tệp'}
                        </p>
                      </section>
                    )}

                    {/* Thông báo khóa (Chỉ xem) */}
                    {!activeSession.isEditable && (
                      <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50/70 px-4 py-3 text-xs font-semibold text-red-900 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300">
                        <Lock className="h-4 w-4 shrink-0" />
                        <span>Buổi điểm danh đã khóa (Chỉ xem)</span>
                      </div>
                    )}

                    {/* Chỉ hiện bảng danh sách sau khi đã upload / có học sinh */}
                    {activeSession.records.length > 0 && (
                      <>
                      <section className="overflow-hidden rounded-3xl border border-black/10 bg-white shadow-2xs dark:border-white/10 dark:bg-[#161B22]">

                        <div className="overflow-x-auto">
                          <table className="w-full border-collapse text-left text-sm">
                            <thead>
                              <tr className="border-b border-black/10 bg-[#FAF9F7] text-xs font-bold uppercase tracking-wider text-black/70 dark:border-white/10 dark:bg-[#0E1117] dark:text-white/70">
                                <th className="w-12 px-4 py-3.5">No.</th>
                                <th className="px-4 py-3.5">MSHS</th>
                                <th className="px-4 py-3.5">Họ tên</th>
                                <th className="w-16 px-4 py-3.5">Ảnh</th>
                                <th className="px-4 py-3.5 text-center">
                                  Điểm danh
                                </th>
                                <th className="w-44 px-4 py-3.5">Đánh giá</th>
                                <th className="w-44 px-4 py-3.5">Giám thị</th>
                                <th className="w-44 px-4 py-3.5">Phụ huynh</th>
                                <th className="w-44 px-4 py-3.5">
                                  Thông báo khẩn
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-black/5 dark:divide-white/10">
                              {visibleRecords.map((row, idx) => {
                                const statusOptions: {
                                  value: AttendanceStatusType;
                                  label: string;
                                  activeClass: string;
                                  icon: React.ReactNode;
                                }[] = [
                                  {
                                    value: 'PRESENT',
                                    label: 'Có mặt',
                                    activeClass: 'bg-emerald-600 text-white shadow-2xs',
                                    icon: <Check className="h-3.5 w-3.5" />,
                                  },
                                  {
                                    value: 'LATE',
                                    label: 'Đi muộn',
                                    activeClass: 'bg-amber-500 text-white shadow-2xs',
                                    icon: <Clock className="h-3.5 w-3.5" />,
                                  },
                                  {
                                    value: 'ABSENT_EXCUSED',
                                    label: 'Vắng có phép',
                                    activeClass: 'bg-sky-600 text-white shadow-2xs',
                                    icon: <FileCheck2 className="h-3.5 w-3.5" />,
                                  },
                                  {
                                    value: 'ABSENT_UNEXCUSED',
                                    label: 'Vắng không phép',
                                    activeClass: 'bg-red-600 text-white shadow-2xs',
                                    icon: <X className="h-3.5 w-3.5" />,
                                  },
                                ];

                                return (
                                  <tr
                                    key={row.studentId}
                                    className="transition hover:bg-black/[0.015] dark:hover:bg-white/[0.03]"
                                  >
                                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-semibold text-black/60 dark:text-white/60">
                                      {idx + 1}
                                    </td>
                                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-bold text-[#0B0D12] dark:text-white">
                                      {row.mshs}
                                    </td>
                                    <td className="whitespace-nowrap px-4 py-3.5 font-semibold">
                                      {row.fullName}
                                    </td>
                                    <td className="px-4 py-3">
                                      <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl border border-black/15 bg-[#FAF9F7] text-black/30 dark:border-white/15 dark:bg-[#0E1117] dark:text-white/30">
                                        <User className="h-5 w-5" />
                                      </div>
                                    </td>
                                    <td className="whitespace-nowrap px-4 py-3 text-center">
                                      <div className="inline-flex items-center gap-0.5 rounded-xl border border-black/10 bg-[#FAF9F7] p-1 dark:border-white/10 dark:bg-[#0E1117]">
                                        {statusOptions.map((opt) => {
                                          const active = row.status === opt.value;
                                          return (
                                            <button
                                              key={opt.value}
                                              type="button"
                                              disabled={!activeSession.isEditable}
                                              onClick={() =>
                                                handleStatusChange(row, opt.value)
                                              }
                                              title={opt.label}
                                              aria-label={opt.label}
                                              className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg transition disabled:cursor-not-allowed ${
                                                active
                                                  ? opt.activeClass
                                                  : 'text-black/45 hover:bg-black/5 hover:text-black dark:text-white/45 dark:hover:bg-white/10 dark:hover:text-white'
                                              }`}
                                            >
                                              {opt.icon}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </td>
                                    <td className="w-44 px-4 py-3">
                                      <input
                                        type="text"
                                        disabled={!canEvaluateToday}
                                        value={row.teacherNote || ''}
                                        onChange={(e) =>
                                          handleFieldChange(
                                            row.studentId,
                                            'teacherNote',
                                            e.target.value,
                                          )
                                        }
                                        placeholder={
                                          canEvaluateToday
                                            ? 'Đánh giá...'
                                            : 'Chỉ đánh giá hôm nay'
                                        }
                                        className="w-full min-w-[140px] rounded-lg border border-black/15 bg-[#FAF9F7] px-2.5 py-1.5 text-xs text-[#0B0D12] outline-none focus:border-[#F37021] disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/15 dark:bg-[#0E1117] dark:text-white dark:placeholder:text-white/40"
                                      />
                                    </td>
                                    <td className="w-44 px-4 py-3">
                                      {isAdminRole && activeSession.isEditable ? (
                                        <input
                                          type="text"
                                          value={row.proctorComment || ''}
                                          onChange={(e) =>
                                            handleFieldChange(
                                              row.studentId,
                                              'proctorComment',
                                              e.target.value,
                                            )
                                          }
                                          placeholder="Giám thị..."
                                          className="w-full min-w-[130px] rounded-lg border border-black/15 bg-[#FAF9F7] px-2.5 py-1.5 text-xs text-[#0B0D12] outline-none focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117] dark:text-white dark:placeholder:text-white/40"
                                        />
                                      ) : (
                                        <span className="text-xs text-black/70 dark:text-white/70">
                                          {row.proctorComment || '—'}
                                        </span>
                                      )}
                                    </td>
                                    <td className="w-44 px-4 py-3">
                                      {isAdminRole && activeSession.isEditable ? (
                                        <input
                                          type="text"
                                          value={row.parentRequestReason || ''}
                                          onChange={(e) =>
                                            handleFieldChange(
                                              row.studentId,
                                              'parentRequestReason',
                                              e.target.value,
                                            )
                                          }
                                          placeholder="Phụ huynh..."
                                          className="w-full min-w-[130px] rounded-lg border border-black/15 bg-[#FAF9F7] px-2.5 py-1.5 text-xs text-[#0B0D12] outline-none focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117] dark:text-white dark:placeholder:text-white/40"
                                        />
                                      ) : (
                                        <span className="text-xs text-black/70 dark:text-white/70">
                                          {row.parentRequestReason || '—'}
                                        </span>
                                      )}
                                    </td>
                                    <td className="w-44 px-4 py-3">
                                      {isAdminRole && activeSession.isEditable ? (
                                        <input
                                          type="text"
                                          value={row.emergencyNotice || ''}
                                          onChange={(e) =>
                                            handleFieldChange(
                                              row.studentId,
                                              'emergencyNotice',
                                              e.target.value,
                                            )
                                          }
                                          placeholder="Thông báo khẩn..."
                                          className="w-full min-w-[130px] rounded-lg border border-black/15 bg-[#FAF9F7] px-2.5 py-1.5 text-xs text-[#0B0D12] outline-none focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117] dark:text-white dark:placeholder:text-white/40"
                                        />
                                      ) : (
                                        <span
                                          className={`text-xs ${
                                            row.emergencyNotice
                                              ? 'font-semibold text-red-600 dark:text-red-400'
                                              : 'text-black/45 dark:text-white/45'
                                          }`}
                                        >
                                          {row.emergencyNotice || '—'}
                                        </span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        {visibleCount < filteredRecords.length && (
                          <div
                            ref={loadMoreRef}
                            className="flex items-center justify-center gap-2 border-t border-black/5 py-3 text-xs font-medium text-black/50 dark:border-white/10 dark:text-white/50"
                          >
                            <Loader2 className="h-4 w-4 animate-spin text-[#F37021]" />
                            <span>Đang tải thêm học sinh...</span>
                          </div>
                        )}
                      </section>

                      {activeSession.isEditable && dirtyStudentIds.size > 0 && (
                        <div className="flex justify-end pt-1">
                          <button
                            type="button"
                            disabled={savingBatch}
                            onClick={handleSaveBatch}
                            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#F37021] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#d95f18] disabled:opacity-60"
                          >
                            {savingBatch && (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            )}
                            <span>
                              {savingBatch ? 'Đang lưu...' : 'Lưu điểm danh'}
                            </span>
                          </button>
                        </div>
                      )}
                      </>
                    )}
                  </>
                ) : null}
              </div>
            )}
          </div>
        )}
      </div>

      {leaveConfirmOpen && (
        <div
          onClick={() => setLeaveConfirmOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-black/10 bg-white p-6 shadow-2xl dark:border-white/10 dark:bg-[#161B22]"
          >
            <h3 className="font-display text-xl font-bold text-[#0B0D12] dark:text-white">
              Chưa lưu thay đổi
            </h3>
            <p className="mt-1.5 text-sm text-black/60 dark:text-white/60">
              Dữ liệu sẽ bị mất nếu rời trang.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setLeaveConfirmOpen(false)}
                className="cursor-pointer rounded-xl border border-black/15 bg-white px-4 py-2 text-xs font-semibold text-[#0B0D12] transition hover:bg-black/5 dark:border-white/15 dark:bg-[#0E1117] dark:text-white dark:hover:bg-white/10"
              >
                Ở lại
              </button>
              <button
                type="button"
                onClick={() => {
                  setLeaveConfirmOpen(false);
                  setDirtyStudentIds(new Set());
                  router.push(isDirectSessionMode ? '/schedule' : '/dashboard');
                }}
                className="cursor-pointer rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-red-700"
              >
                Thoát
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AttendancePage() {
  return (
    <DashboardShell hideHeader>
      {(user) => <AttendanceContent user={user} />}
    </DashboardShell>
  );
}
