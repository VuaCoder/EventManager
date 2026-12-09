'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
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
  Lock,
  Plus,
  Search,
  Send,
  ShieldAlert,
  Unlock,
  UploadCloud,
  X,
} from 'lucide-react';
import LoginModal from '@/components/LoginModal';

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

function CalendarSkeleton() {
  return (
    <div className="animate-pulse space-y-5">
      <div className="flex items-center justify-between">
        <div className="h-8 w-44 rounded-xl bg-black/[0.08]" />
        <div className="flex gap-2">
          <div className="h-9 w-9 rounded-xl bg-black/[0.08]" />
          <div className="h-9 w-24 rounded-xl bg-black/[0.08]" />
          <div className="h-9 w-9 rounded-xl bg-black/[0.08]" />
        </div>
      </div>
      <div className="grid grid-cols-7 gap-2.5">
        {Array.from({ length: 28 }).map((_, i) => (
          <div
            key={i}
            className="h-28 rounded-2xl border border-black/5 bg-white p-3"
          >
            <div className="h-4 w-6 rounded bg-black/[0.08]" />
            <div className="mt-3 h-7 w-full rounded-lg bg-black/[0.05]" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function AttendancePage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);

  const todayVn = useMemo(() => getTodayVnDate(), []);
  const [currentMonth, setCurrentMonth] = useState<string>(() => todayVn.slice(0, 7));
  const [clubs, setClubs] = useState<CalendarClubItem[]>([]);
  const [calendarSessions, setCalendarSessions] = useState<CalendarSessionItem[]>([]);
  const [loadingCalendar, setLoadingCalendar] = useState(false);

  const [activeSession, setActiveSession] = useState<AttendanceSessionDetail | null>(null);
  const [loadingSession, setLoadingSession] = useState(false);

  const [searchExpanded, setSearchExpanded] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const [unlockReasonInput, setUnlockReasonInput] = useState('');
  const [submittingUnlock, setSubmittingUnlock] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const detailSectionRef = useRef<HTMLDivElement>(null);
  const noteTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const [notifyApi, contextHolder] = notification.useNotification();

  const isAdminRole =
    user?.role === 'SUPER_ADMIN' || user?.role === 'CLUB_ADMIN';
  const hasAttendanceRole = Boolean(user && ALLOWED_ROLES.has(user.role));

  const fetchCurrentUser = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/me`, {
        credentials: 'include',
      });
      if (!res.ok) {
        setUser(null);
        setLoginModalOpen(true);
        return;
      }
      const data = (await res.json()) as { user?: AuthUser };
      if (data.user) {
        setUser(data.user);
      } else {
        setUser(null);
        setLoginModalOpen(true);
      }
    } catch {
      setUser(null);
      setLoginModalOpen(true);
    } finally {
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    fetchCurrentUser();
  }, [fetchCurrentUser]);

  const loadCalendar = useCallback(
    async (monthStr: string) => {
      if (!hasAttendanceRole) return;
      setLoadingCalendar(true);
      try {
        const res = await fetch(
          `${API_BASE_URL}/attendance/calendar?month=${encodeURIComponent(monthStr)}`,
          { credentials: 'include' },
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
    if (authChecked && hasAttendanceRole) {
      loadCalendar(currentMonth);
    }
  }, [authChecked, hasAttendanceRole, currentMonth, loadCalendar]);

  const openSession = async (dateStr: string, clubId?: string) => {
    setLoadingSession(true);
    try {
      const params = new URLSearchParams({ date: dateStr });
      if (clubId) params.set('clubId', clubId);
      const res = await fetch(
        `${API_BASE_URL}/attendance/session?${params.toString()}`,
        { credentials: 'include' },
      );
      const data = (await res.json()) as {
        session?: AttendanceSessionDetail;
        message?: string;
      };
      if (!res.ok || !data.session) {
        throw new Error(data.message || 'Không thể mở danh sách lớp.');
      }
      setActiveSession(data.session);
      setSearchQuery('');
      setSearchExpanded(false);
      loadCalendar(currentMonth);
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
  };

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
      setLastSavedAt(new Date().toLocaleTimeString('vi-VN'));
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

  const persistRecord = async (
    studentId: string,
    payload: { status?: AttendanceStatusType; teacherNote?: string },
  ) => {
    if (!activeSession || !activeSession.isEditable) return;
    setSavingStudentId(studentId);
    try {
      const res = await fetch(
        `${API_BASE_URL}/attendance/sessions/${activeSession.id}/records/${studentId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(payload),
        },
      );
      const data = (await res.json()) as {
        record?: AttendanceStudentRow;
        message?: string;
      };
      if (!res.ok || !data.record) {
        throw new Error(data.message || 'Lưu điểm danh thất bại.');
      }

      setActiveSession((prev) =>
        prev
          ? {
              ...prev,
              records: prev.records.map((item) =>
                item.studentId === studentId ? data.record! : item,
              ),
            }
          : prev,
      );
      setLastSavedAt(new Date().toLocaleTimeString('vi-VN'));
    } catch (err) {
      notifyApi.error({
        title: 'Chưa lưu được thay đổi',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setSavingStudentId(null);
    }
  };

  const handleTogglePresence = (row: AttendanceStudentRow, present: boolean) => {
    if (!activeSession?.isEditable) return;
    const nextStatus: AttendanceStatusType = present
      ? 'PRESENT'
      : 'ABSENT_UNEXCUSED';

    setActiveSession((prev) =>
      prev
        ? {
            ...prev,
            records: prev.records.map((item) =>
              item.studentId === row.studentId
                ? { ...item, status: nextStatus }
                : item,
            ),
          }
        : prev,
    );
    persistRecord(row.studentId, { status: nextStatus });
  };

  const handleNoteChange = (studentId: string, value: string) => {
    if (!activeSession?.isEditable) return;

    setActiveSession((prev) =>
      prev
        ? {
            ...prev,
            records: prev.records.map((item) =>
              item.studentId === studentId
                ? { ...item, teacherNote: value }
                : item,
            ),
          }
        : prev,
    );

    if (noteTimersRef.current[studentId]) {
      clearTimeout(noteTimersRef.current[studentId]);
    }
    noteTimersRef.current[studentId] = setTimeout(() => {
      persistRecord(studentId, { teacherNote: value });
    }, 450);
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

  return (
    <div className="min-h-screen bg-[#FAF9F7] text-[#0B0D12]">
      {contextHolder}

      {/* Header gọn gàng: không gạch dưới, nút quay lại expandable khi hover, không subtitle */}
      <header className="mx-auto flex max-w-7xl items-center gap-4 px-5 pt-7 pb-3 sm:px-8">
        <Link
          href="/"
          aria-label="Quay lại trang chủ"
          className="group inline-flex h-10 items-center overflow-hidden rounded-full border border-black/15 bg-white px-2.5 text-xs font-semibold text-[#0B0D12] shadow-2xs transition-all duration-300 hover:border-[#F37021] hover:px-4"
        >
          <ArrowLeft className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:-translate-x-0.5" />
          <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-300 group-hover:ml-2 group-hover:max-w-[90px] group-hover:opacity-100">
            Trang chủ
          </span>
        </Link>

        <h1 className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">
          Điểm Danh Học Sinh
        </h1>
      </header>

      <main className="mx-auto max-w-7xl px-5 py-5 sm:px-8">
        {!authChecked ? (
          <CalendarSkeleton />
        ) : !user ? (
          <div className="mx-auto max-w-lg rounded-3xl border border-black/10 bg-white p-10 text-center shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F37021]/10 text-[#F37021]">
              <Lock className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-display text-xl font-bold">
              Yêu cầu đăng nhập
            </h2>
            <p className="mt-2 text-sm text-black/60">
              Vui lòng đăng nhập bằng tài khoản Giáo viên hoặc Quản lý CLB để xem lịch và điểm danh.
            </p>
            <button
              type="button"
              onClick={() => setLoginModalOpen(true)}
              className="mt-6 cursor-pointer rounded-xl bg-[#0B0D12] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#F37021]"
            >
              Mở cửa sổ đăng nhập
            </button>
          </div>
        ) : !hasAttendanceRole ? (
          <div className="mx-auto max-w-lg rounded-3xl border border-amber-200 bg-amber-50 p-10 text-center">
            <ShieldAlert className="mx-auto h-10 w-10 text-amber-600" />
            <h2 className="mt-3 font-display text-lg font-bold text-amber-950">
              Chưa được cấp quyền điểm danh
            </h2>
            <p className="mt-2 text-sm text-amber-900/80">
              Vai trò hiện tại của bạn là{' '}
              <strong>{USER_ROLE_LABELS[user.role]}</strong>. Chức năng này dành cho Giáo viên CLB, Giáo viên chủ nhiệm và Quản lý CLB.
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Lịch các buổi học / CLB */}
            <section className="rounded-3xl border border-black/10 bg-white p-5 shadow-2xs sm:p-6">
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
                <CalendarSkeleton />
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

                            {daySessions.length === 0 && (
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

            {/* Chi tiết buổi học khi bấm vào ô lịch */}
            {(loadingSession || activeSession) && (
              <div ref={detailSectionRef} className="space-y-6">
                {loadingSession ? (
                  <div className="animate-pulse rounded-3xl border border-black/10 bg-white p-8">
                    <div className="h-5 w-60 rounded bg-black/[0.08]" />
                    <div className="mt-4 h-28 rounded-2xl bg-black/[0.05]" />
                  </div>
                ) : activeSession ? (
                  <>
                    {/* Header nhỏ của buổi đang chọn */}
                    <div className="flex flex-wrap items-center justify-between gap-3 px-1">
                      <div className="flex items-center gap-3">
                        <h3 className="font-display text-lg font-bold">
                          {activeSession.clubName} • {activeSession.date}
                        </h3>
                        {lastSavedAt && (
                          <span className="text-xs font-medium text-emerald-700">
                            Đã lưu lúc {lastSavedAt}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveSession(null)}
                        className="cursor-pointer rounded-xl border border-black/10 bg-white px-3 py-1.5 text-xs font-semibold text-black/70 transition hover:text-black"
                      >
                        Đóng
                      </button>
                    </div>

                    {/* Khung Upload Drag & Drop (.csv / .xlsx) khi buổi còn mở */}
                    {activeSession.isEditable && (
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
                            : 'border-black/15 bg-white hover:border-[#F37021]/60'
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

                    {/* Thông báo khóa sau 24h & gửi yêu cầu mở khóa */}
                    {!activeSession.isEditable && (
                      <section className="rounded-3xl border border-red-200 bg-red-50/70 p-6">
                        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                          <div className="max-w-xl">
                            <h4 className="flex items-center gap-2 font-display text-base font-bold text-red-900">
                              <Lock className="h-4 w-4" />
                              <span>Buổi điểm danh đã khóa sau 24 giờ (Chỉ xem)</span>
                            </h4>
                            <p className="mt-1 text-xs leading-relaxed text-red-900/75">
                              Nếu cần chỉnh sửa lại, vui lòng gửi yêu cầu kèm lý do để <strong>SUPER_ADMIN</strong> hoặc <strong>CLUB_ADMIN</strong> mở khóa (ghi nhận vào AuditLog).
                            </p>
                          </div>

                          <div className="flex w-full max-w-lg flex-col gap-2 sm:flex-row">
                            <input
                              type="text"
                              value={unlockReasonInput}
                              onChange={(e) => setUnlockReasonInput(e.target.value)}
                              placeholder="Nhập lý do cần mở khóa điểm danh..."
                              className="flex-1 rounded-xl border border-red-200 bg-white px-3.5 py-2.5 text-xs outline-none focus:border-[#F37021]"
                            />
                            {isAdminRole ? (
                              <button
                                type="button"
                                disabled={submittingUnlock}
                                onClick={() => handleAdminUnlock()}
                                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#0B0D12] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#F37021] disabled:opacity-60"
                              >
                                <Unlock className="h-3.5 w-3.5" />
                                <span>Mở khóa ngay</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={submittingUnlock}
                                onClick={handleRequestUnlock}
                                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#F37021] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#d95d12] disabled:opacity-60"
                              >
                                <Send className="h-3.5 w-3.5" />
                                <span>Gửi yêu cầu mở khóa</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {activeSession.unlockRequests.length > 0 && (
                          <div className="mt-5 border-t border-red-200/80 pt-4">
                            <div className="space-y-2">
                              {activeSession.unlockRequests.map((req) => (
                                <div
                                  key={req.id}
                                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200/70 bg-white px-4 py-2.5 text-xs"
                                >
                                  <div>
                                    <span className="font-bold">{req.requestedByName}</span>{' '}
                                    <span className="text-black/50">({req.requestedByEmail})</span>
                                    <span className="mx-2 text-black/30">•</span>
                                    <span className="text-black/80">{req.reason}</span>
                                  </div>
                                  {isAdminRole && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleAdminUnlock(
                                          `Duyệt yêu cầu của ${req.requestedByName}: ${req.reason}`,
                                        )
                                      }
                                      className="cursor-pointer rounded-lg bg-[#0B0D12] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#F37021]"
                                    >
                                      Duyệt & Mở khóa
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </section>
                    )}

                    {/* Chỉ hiện bảng danh sách sau khi đã upload / có học sinh */}
                    {activeSession.records.length > 0 && (
                      <section className="overflow-hidden rounded-3xl border border-black/10 bg-white shadow-2xs">
                        {/* Thanh tìm kiếm expandable độ tương phản cao */}
                        <div className="flex items-center justify-end border-b border-black/10 px-6 py-4">
                          <div
                            className={`flex items-center overflow-hidden rounded-xl border transition-all duration-300 ${
                              searchExpanded
                                ? 'w-72 border-[#0B0D12] bg-white px-3.5 py-2 shadow-xs'
                                : 'w-10 cursor-pointer border-black/25 bg-white p-2.5 hover:border-[#0B0D12]'
                            }`}
                            onClick={() => {
                              if (!searchExpanded) {
                                setSearchExpanded(true);
                                setTimeout(() => searchInputRef.current?.focus(), 60);
                              }
                            }}
                          >
                            <Search className="h-4 w-4 shrink-0 text-[#0B0D12]" />
                            {searchExpanded && (
                              <>
                                <input
                                  ref={searchInputRef}
                                  type="text"
                                  value={searchQuery}
                                  onChange={(e) => setSearchQuery(e.target.value)}
                                  placeholder="Tìm MSHS, họ tên hoặc lớp..."
                                  className="ml-2.5 w-full bg-transparent text-xs font-medium text-[#0B0D12] placeholder:text-black/50 outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSearchQuery('');
                                    setSearchExpanded(false);
                                  }}
                                  aria-label="Đóng tìm kiếm"
                                  className="ml-1.5 cursor-pointer text-black/50 hover:text-[#0B0D12]"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="overflow-x-auto">
                          <table className="w-full border-collapse text-left text-sm">
                            <thead>
                              <tr className="border-b border-black/10 bg-[#FAF9F7] text-xs font-bold uppercase tracking-wider text-black/70">
                                <th className="px-6 py-3.5">MSHS</th>
                                <th className="px-6 py-3.5">Họ và tên</th>
                                <th className="px-6 py-3.5">Lớp</th>
                                <th className="px-6 py-3.5">Ghi chú</th>
                                <th className="px-6 py-3.5 text-right">
                                  Có mặt / Không có mặt
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-black/5">
                              {filteredRecords.map((row) => {
                                const isPresent =
                                  row.status === 'PRESENT' || row.status === 'LATE';
                                return (
                                  <tr
                                    key={row.studentId}
                                    className="transition hover:bg-black/[0.015]"
                                  >
                                    <td className="whitespace-nowrap px-6 py-4 font-mono text-xs font-bold text-[#0B0D12]">
                                      {row.mshs}
                                    </td>
                                    <td className="whitespace-nowrap px-6 py-4 font-semibold">
                                      {row.fullName}
                                    </td>
                                    <td className="whitespace-nowrap px-6 py-4 text-xs font-medium text-black/75">
                                      {row.className}
                                    </td>
                                    <td className="min-w-[220px] px-6 py-3">
                                      <input
                                        type="text"
                                        disabled={!activeSession.isEditable}
                                        value={row.teacherNote || ''}
                                        onChange={(e) =>
                                          handleNoteChange(
                                            row.studentId,
                                            e.target.value,
                                          )
                                        }
                                        placeholder={
                                          activeSession.isEditable
                                            ? 'Nhập ghi chú...'
                                            : 'Không có ghi chú'
                                        }
                                        className="w-full rounded-lg border border-black/15 bg-[#FAF9F7] px-3 py-1.5 text-xs text-[#0B0D12] outline-none focus:border-[#F37021] disabled:cursor-not-allowed disabled:opacity-70"
                                      />
                                    </td>
                                    <td className="whitespace-nowrap px-6 py-3 text-right">
                                      <div className="inline-flex items-center gap-1.5 rounded-xl border border-black/10 bg-[#FAF9F7] p-1">
                                        <button
                                          type="button"
                                          disabled={!activeSession.isEditable}
                                          onClick={() =>
                                            handleTogglePresence(row, true)
                                          }
                                          className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed ${
                                            isPresent
                                              ? 'bg-emerald-600 text-white shadow-2xs'
                                              : 'text-black/65 hover:text-black'
                                          }`}
                                        >
                                          <Check className="h-3.5 w-3.5" />
                                          <span>Có mặt</span>
                                        </button>
                                        <button
                                          type="button"
                                          disabled={!activeSession.isEditable}
                                          onClick={() =>
                                            handleTogglePresence(row, false)
                                          }
                                          className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed ${
                                            !isPresent
                                              ? 'bg-red-600 text-white shadow-2xs'
                                              : 'text-black/65 hover:text-black'
                                          }`}
                                        >
                                          <X className="h-3.5 w-3.5" />
                                          <span>Không có mặt</span>
                                        </button>
                                      </div>
                                      {savingStudentId === row.studentId && (
                                        <span className="ml-2 text-[11px] text-black/45">
                                          Đang lưu...
                                        </span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </section>
                    )}
                  </>
                ) : null}
              </div>
            )}
          </div>
        )}
      </main>

      <LoginModal
        open={loginModalOpen}
        notice="Vui lòng đăng nhập để sử dụng chức năng Điểm danh."
        onClose={() => setLoginModalOpen(false)}
        onAuthSuccess={(loggedUser) => {
          setUser(loggedUser);
          setLoginModalOpen(false);
        }}
      />
    </div>
  );
}
