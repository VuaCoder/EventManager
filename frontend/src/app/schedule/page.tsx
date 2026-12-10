'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { notification } from 'antd';
import {
  AuthUser,
  MonthlyScheduleResponse,
  ScheduleClubOption,
  ScheduleSessionItem,
  SessionStatusValue,
  SessionTypeValue,
  WeeklyScheduleResponse,
} from '@scms/shared';
import {
  ArrowLeft,
  Calendar as CalendarIcon,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Lock,
  MapPin,
  Pencil,
  Plus,
  Send,
  Trash2,
  Unlock,
  User,
  Users,
  X,
} from 'lucide-react';
import AppDatePicker from '@/components/AppDatePicker';
import AppSelect from '@/components/AppSelect';
import DashboardShell from '@/components/DashboardShell';
import ScheduleCalendar, {
  CalendarEventItem,
} from '@/components/ScheduleCalendar';
import { fetchWithAuth } from '@/lib/api';

const ADMIN_ROLES = new Set(['SUPER_ADMIN', 'CLUB_ADMIN']);
const ATTENDANCE_ROLES = new Set([
  'SUPER_ADMIN',
  'CLUB_ADMIN',
  'CLUB_TEACHER',
  'HOMEROOM_TEACHER',
]);

const DAY_HEADERS = [
  { short: 'T2', full: 'Thứ 2' },
  { short: 'T3', full: 'Thứ 3' },
  { short: 'T4', full: 'Thứ 4' },
  { short: 'T5', full: 'Thứ 5' },
  { short: 'T6', full: 'Thứ 6' },
  { short: 'T7', full: 'Thứ 7' },
  { short: 'CN', full: 'Chủ nhật' },
];

// Vertical time axis: 07:00 -> 21:00, labeled every 2 hours
const START_HOUR = 7;
const END_HOUR = 21;
const TOTAL_MINUTES = (END_HOUR - START_HOUR) * 60;
const SLOT_HOURS = [7, 9, 11, 13, 15, 17, 19, 21];
const TWO_HOUR_HEIGHT = 96;
const GRID_HEIGHT = (SLOT_HOURS.length - 1) * TWO_HOUR_HEIGHT;

const CLUB_PALETTES = [
  'bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-violet-500/20',
  'bg-gradient-to-br from-rose-400 to-pink-500 text-white shadow-rose-500/20',
  'bg-gradient-to-br from-[#F37021] to-orange-600 text-white shadow-orange-500/20',
  'bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sky-500/20',
  'bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-emerald-500/20',
];

function getTodayVnDate(): string {
  return new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
}

function getNowVnMinutes(): number {
  const vn = new Date(Date.now() + 7 * 3600_000);
  return vn.getUTCHours() * 60 + vn.getUTCMinutes();
}

function getMondayOfWeek(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00.000Z`);
  const day = d.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function addMonths(monthStr: string, delta: number): string {
  const [y, m] = monthStr.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function formatMonthTitle(monthStr: string): string {
  const [y, m] = monthStr.split('-').map(Number);
  return `Tháng ${m}, ${y}`;
}

function formatDayMonth(dateStr: string): string {
  const [, m, d] = dateStr.split('-');
  return `${d}/${m}`;
}

function formatFullDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function formatHourLabel(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

interface PositionedSession {
  session: ScheduleSessionItem;
  topPx: number;
  heightPx: number;
  colIndex: number;
  totalCols: number;
}

function layoutDaySessions(items: ScheduleSessionItem[]): PositionedSession[] {
  if (items.length === 0) return [];

  const parsed = items
    .map((session) => {
      const rawStart = timeToMinutes(session.startTime);
      const rawEnd = timeToMinutes(session.endTime);
      const clampedStart = Math.max(
        START_HOUR * 60,
        Math.min(END_HOUR * 60 - 30, rawStart),
      );
      const clampedEnd = Math.max(
        clampedStart + 30,
        Math.min(END_HOUR * 60, rawEnd),
      );
      return { session, start: clampedStart, end: clampedEnd };
    })
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const clusters: (typeof parsed)[] = [];
  let currentCluster: typeof parsed = [];
  let clusterEnd = -1;

  for (const item of parsed) {
    if (currentCluster.length === 0 || item.start < clusterEnd) {
      currentCluster.push(item);
      clusterEnd = Math.max(clusterEnd, item.end);
    } else {
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterEnd = item.end;
    }
  }
  if (currentCluster.length > 0) clusters.push(currentCluster);

  const result: PositionedSession[] = [];
  for (const cluster of clusters) {
    const colEnds: number[] = [];
    const assigned: { item: (typeof parsed)[number]; colIndex: number }[] = [];

    for (const item of cluster) {
      let placed = -1;
      for (let c = 0; c < colEnds.length; c += 1) {
        if (colEnds[c] <= item.start) {
          placed = c;
          colEnds[c] = item.end;
          break;
        }
      }
      if (placed === -1) {
        placed = colEnds.length;
        colEnds.push(item.end);
      }
      assigned.push({ item, colIndex: placed });
    }

    const totalCols = Math.max(1, colEnds.length);
    for (const { item, colIndex } of assigned) {
      const topPx =
        ((item.start - START_HOUR * 60) / TOTAL_MINUTES) * GRID_HEIGHT;
      const heightPx = Math.max(
        46,
        ((item.end - item.start) / TOTAL_MINUTES) * GRID_HEIGHT,
      );
      result.push({
        session: item.session,
        topPx,
        heightPx,
        colIndex,
        totalCols,
      });
    }
  }

  return result;
}

function buildMonthGrid(
  monthStr: string,
): Array<{ date: string | null; dayNum?: number }> {
  const [y, m] = monthStr.split('-').map(Number);
  const firstDay = new Date(Date.UTC(y, m - 1, 1));
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const jsDay = firstDay.getUTCDay();
  const leadingEmpty = jsDay === 0 ? 6 : jsDay - 1;

  const cells: Array<{ date: string | null; dayNum?: number }> = [];
  for (let i = 0; i < leadingEmpty; i += 1) {
    cells.push({ date: null });
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    cells.push({
      date: `${monthStr}-${String(d).padStart(2, '0')}`,
      dayNum: d,
    });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ date: null });
  }
  return cells;
}

interface SessionFormState {
  clubId: string;
  date: string;
  startTime: string;
  endTime: string;
  type: SessionTypeValue;
  status: SessionStatusValue;
  topic: string;
  notes: string;
}

function ScheduleContent({ user }: { user: AuthUser }) {
  const router = useRouter();

  const todayVn = useMemo(() => getTodayVnDate(), []);
  const [viewMode, setViewMode] = useState<'week' | 'month'>('week');
  const [weekStart, setWeekStart] = useState<string>(() =>
    getMondayOfWeek(getTodayVnDate()),
  );
  const [activeMonth, setActiveMonth] = useState<string>(() =>
    getTodayVnDate().slice(0, 7),
  );

  const [selectedClubId, setSelectedClubId] = useState<string>('');
  const [clubs, setClubs] = useState<ScheduleClubOption[]>([]);
  const [sessions, setSessions] = useState<ScheduleSessionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [nowMinutes, setNowMinutes] = useState<number>(() => getNowVnMinutes());

  // Custom dropdowns state
  const [clubMenuOpen, setClubMenuOpen] = useState(false);
  const [viewMenuOpen, setViewMenuOpen] = useState(false);

  const clubMenuRef = useRef<HTMLDivElement>(null);
  const viewMenuRef = useRef<HTMLDivElement>(null);

  // Event detail / edit / request modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<
    'detail' | 'edit' | 'create' | 'request'
  >('detail');
  const [selectedSession, setSelectedSession] =
    useState<ScheduleSessionItem | null>(null);
  const [unlockReason, setUnlockReason] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [unlockingSession, setUnlockingSession] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [form, setForm] = useState<SessionFormState>({
    clubId: '',
    date: todayVn,
    startTime: '07:00',
    endTime: '09:00',
    type: 'REGULAR',
    status: 'SCHEDULED',
    topic: '',
    notes: '',
  });

  const [notifyApi, contextHolder] = notification.useNotification();
  const isAdmin = Boolean(user && ADMIN_ROLES.has(user.role));
  const canAttend = Boolean(user && ATTENDANCE_ROLES.has(user.role));

  // Close popovers on click outside
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (clubMenuRef.current && !clubMenuRef.current.contains(target)) {
        setClubMenuOpen(false);
      }
      if (viewMenuRef.current && !viewMenuRef.current.contains(target)) {
        setViewMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Close modal on Escape
  useEffect(() => {
    if (!modalOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [modalOpen]);

  // Update current time indicator every minute
  useEffect(() => {
    const timer = setInterval(() => setNowMinutes(getNowVnMinutes()), 60_000);
    return () => clearInterval(timer);
  }, []);

  // Auth is managed by DashboardShell

  const fetchSchedule = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedClubId) params.set('clubId', selectedClubId);

      if (viewMode === 'week') {
        params.set('weekStart', weekStart);
        const res = await fetchWithAuth(`/schedule/week?${params.toString()}`);
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as {
            message?: string;
          };
          throw new Error(err.message || 'Không thể tải lịch tuần.');
        }
        const data = (await res.json()) as WeeklyScheduleResponse;
        setClubs(data.clubs);
        setSessions(data.sessions);
      } else {
        params.set('month', activeMonth);
        const res = await fetchWithAuth(`/schedule/month?${params.toString()}`);
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as {
            message?: string;
          };
          throw new Error(err.message || 'Không thể tải lịch tháng.');
        }
        const data = (await res.json()) as MonthlyScheduleResponse;
        setClubs(data.clubs);
        setSessions(data.sessions);
      }
    } catch (err) {
      notifyApi.error({
        title: 'Lỗi tải lịch',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setLoading(false);
    }
  }, [user, viewMode, weekStart, activeMonth, selectedClubId, notifyApi]);

  useEffect(() => {
    fetchSchedule();
  }, [fetchSchedule]);

  const clubColorMap = useMemo(() => {
    const map = new Map<string, string>();
    clubs.forEach((c, idx) => {
      map.set(c.id, CLUB_PALETTES[idx % CLUB_PALETTES.length]);
    });
    return map;
  }, [clubs]);

  const weekDays = useMemo(
    () =>
      DAY_HEADERS.map((d, idx) => {
        const date = addDays(weekStart, idx);
        return {
          short: d.short,
          full: d.full,
          date,
          dayMonth: formatDayMonth(date),
          isToday: date === todayVn,
          isPast: date < todayVn,
        };
      }),
    [weekStart, todayVn],
  );

  const sessionsByDate = useMemo(() => {
    const map = new Map<string, ScheduleSessionItem[]>();
    for (const s of sessions) {
      const list = map.get(s.date);
      if (list) list.push(s);
      else map.set(s.date, [s]);
    }
    return map;
  }, [sessions]);

  const monthCells = useMemo(() => buildMonthGrid(activeMonth), [activeMonth]);

  const activeClubLabel = useMemo(() => {
    if (!selectedClubId) return 'Tất cả câu lạc bộ';
    return clubs.find((c) => c.id === selectedClubId)?.name || 'Câu lạc bộ';
  }, [selectedClubId, clubs]);

  const handlePrev = () => {
    if (viewMode === 'week') {
      const nextWeek = addDays(weekStart, -7);
      setWeekStart(nextWeek);
      setActiveMonth(nextWeek.slice(0, 7));
    } else {
      const nextMonth = addMonths(activeMonth, -1);
      setActiveMonth(nextMonth);
      setWeekStart(getMondayOfWeek(`${nextMonth}-01`));
    }
  };

  const handleNext = () => {
    if (viewMode === 'week') {
      const nextWeek = addDays(weekStart, 7);
      setWeekStart(nextWeek);
      setActiveMonth(nextWeek.slice(0, 7));
    } else {
      const nextMonth = addMonths(activeMonth, 1);
      setActiveMonth(nextMonth);
      setWeekStart(getMondayOfWeek(`${nextMonth}-01`));
    }
  };

  const handleToday = () => {
    setWeekStart(getMondayOfWeek(todayVn));
    setActiveMonth(todayVn.slice(0, 7));
  };

  const openCreateModal = (date: string, startTime = '07:00', endTime = '09:00') => {
    if (!isAdmin) return;
    if (date < todayVn) {
      notifyApi.warning({
        title: 'Không thể tạo lịch trong quá khứ',
        description: 'Chỉ có thể thêm lịch mới từ ngày hôm nay trở đi.',
        placement: 'topRight',
      });
      return;
    }
    setSelectedSession(null);
    setModalMode('create');
    setForm({
      clubId: selectedClubId || '',
      date,
      startTime,
      endTime,
      type: 'REGULAR',
      status: 'SCHEDULED',
      topic: '',
      notes: '',
    });
    setModalOpen(true);
  };

  const openDetailModal = (session: ScheduleSessionItem) => {
    setSelectedSession(session);
    setModalMode('detail');
    setForm({
      clubId: session.clubId,
      date: session.date,
      startTime: session.startTime,
      endTime: session.endTime,
      type: session.type,
      status: session.status,
      topic: session.topic || '',
      notes: session.notes || '',
    });
    setModalOpen(true);
  };

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;

    if (!form.clubId) {
      notifyApi.warning({
        title: 'Chưa chọn câu lạc bộ',
        description: 'Vui lòng chọn câu lạc bộ trước khi lưu.',
        placement: 'topRight',
      });
      return;
    }
    if (modalMode === 'create' && form.date < todayVn) {
      notifyApi.warning({
        title: 'Ngày không hợp lệ',
        description: 'Không thể tạo lịch mới cho ngày trong quá khứ.',
        placement: 'topRight',
      });
      return;
    }
    if (form.startTime >= form.endTime) {
      notifyApi.warning({
        title: 'Giờ không hợp lệ',
        description: 'Giờ kết thúc phải sau giờ bắt đầu.',
        placement: 'topRight',
      });
      return;
    }

    setSaving(true);
    try {
      const isEdit = modalMode === 'edit' && selectedSession;
      const path = isEdit
        ? `/schedule/sessions/${selectedSession.id}`
        : '/schedule/sessions';
      const method = isEdit ? 'PATCH' : 'POST';

      const payload = isEdit
        ? form
        : {
            clubId: form.clubId,
            date: form.date,
            startTime: form.startTime,
            endTime: form.endTime,
            type: form.type,
            topic: form.topic,
            notes: form.notes,
          };

      const res = await fetchWithAuth(path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        throw new Error(data.message || 'Không thể lưu buổi học.');
      }

      notifyApi.success({
        title: isEdit ? 'Đã cập nhật lịch' : 'Đã tạo lịch mới',
        placement: 'topRight',
      });
      setModalOpen(false);
      await fetchSchedule();
    } catch (err) {
      notifyApi.error({
        title: 'Lưu thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSession = async () => {
    if (!selectedSession || !isAdmin) return;
    setDeleting(true);
    try {
      const res = await fetchWithAuth(
        `/schedule/sessions/${selectedSession.id}`,
        { method: 'DELETE' },
      );
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          message?: string;
        };
        throw new Error(data.message || 'Không thể xóa buổi học.');
      }
      notifyApi.success({
        title: 'Đã xóa khỏi lịch',
        placement: 'topRight',
      });
      setModalOpen(false);
      await fetchSchedule();
    } catch (err) {
      notifyApi.error({
        title: 'Xóa thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleSubmitUnlockRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSession || unlockReason.trim().length < 5) {
      notifyApi.warning({
        title: 'Thiếu lý do',
        description: 'Vui lòng nhập lý do tối thiểu 5 ký tự.',
        placement: 'topRight',
      });
      return;
    }
    setSubmittingRequest(true);
    try {
      const res = await fetchWithAuth(
        `/attendance/sessions/${selectedSession.id}/unlock-request`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: unlockReason.trim() }),
        },
      );
      const data = (await res.json().catch(() => ({}))) as {
        message?: string;
      };
      if (!res.ok) {
        throw new Error(data.message || 'Gửi yêu cầu thất bại.');
      }
      notifyApi.success({
        title: 'Đã gửi yêu cầu tới Chủ CLB',
        description: 'Yêu cầu mở lại điểm danh đã được gửi thành công.',
        placement: 'topRight',
      });
      setUnlockReason('');
      setModalOpen(false);
      await fetchSchedule();
    } catch (err) {
      notifyApi.error({
        title: 'Không gửi được yêu cầu',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setSubmittingRequest(false);
    }
  };

  const handleAdminUnlockSession = async (reason?: string) => {
    if (!selectedSession || !isAdmin) return;
    setUnlockingSession(true);
    try {
      const res = await fetchWithAuth(
        `/attendance/sessions/${selectedSession.id}/unlock`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            reason: reason || 'Chủ CLB mở khóa cho phép điểm danh lại',
          }),
        },
      );
      const data = (await res.json().catch(() => ({}))) as {
        message?: string;
      };
      if (!res.ok) {
        throw new Error(data.message || 'Mở khóa thất bại.');
      }
      notifyApi.success({
        title: 'Đã mở khóa điểm danh',
        description: 'Buổi học đã được mở lại để điểm danh.',
        placement: 'topRight',
      });
      setSelectedSession({ ...selectedSession, isEditable: true });
      await fetchSchedule();
    } catch (err) {
      notifyApi.error({
        title: 'Mở khóa thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setUnlockingSession(false);
    }
  };

  const nowTopPx =
    nowMinutes >= START_HOUR * 60 && nowMinutes <= END_HOUR * 60
      ? ((nowMinutes - START_HOUR * 60) / TOTAL_MINUTES) * GRID_HEIGHT
      : null;

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      {contextHolder}

      <h1 className="font-display text-2xl font-extrabold tracking-tight">
        Lịch Hoạt Động
      </h1>

      <ScheduleCalendar
        events={sessions.map(
          (s): CalendarEventItem => ({
            id: s.id,
            clubId: s.clubId,
            clubCode: s.clubCode,
            clubName: s.clubName,
            date: s.date,
            startTime: s.startTime,
            endTime: s.endTime,
            title: s.topic || s.clubName,
            subtitle: s.location || s.clubName,
            type: s.type,
            status: s.status,
          }),
        )}
        loading={loading}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        weekStart={weekStart}
        activeMonth={activeMonth}
        onPrev={handlePrev}
        onToday={handleToday}
        onNext={handleNext}
        onEventClick={(ev) => {
          const found = sessions.find((s) => s.id === ev.id);
          if (found) openDetailModal(found);
        }}
        canCreateSlot={isAdmin}
        onSlotClick={openCreateModal}
        filterSlot={
          user.role !== 'CLUB_TEACHER' ? (
            <AppSelect
              variant="pill"
              size="sm"
              value={selectedClubId}
              onChange={setSelectedClubId}
              options={[
                { value: '', label: 'Tất cả câu lạc bộ' },
                ...clubs.map((c) => ({ value: c.id, label: c.name })),
              ]}
              className="min-w-[180px]"
            />
          ) : undefined
        }
      />

      {/* Event Popup Modal (click outside backdrop to close) */}
      {modalOpen && (
        <div
          onClick={() => setModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-3xl border border-black/10 bg-white shadow-2xl dark:border-white/10 dark:bg-[#161B22]"
          >
            {modalMode === 'detail' && selectedSession ? (
              <div>
                {/* Event Cover Image */}
                <div className="relative h-48 w-full overflow-hidden bg-[#0B0D12]">
                  <img
                    src="/images/hero-event.jpg"
                    alt={selectedSession.topic || selectedSession.clubName}
                    className="h-full w-full object-cover object-center opacity-90"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />

                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    aria-label="Đóng"
                    className="absolute right-3.5 top-3.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-neutral-200/90 text-[#0B0D12] shadow-md transition hover:bg-neutral-300 dark:bg-[#161B22]/90 dark:text-white dark:hover:bg-[#161B22]"
                  >
                    <X className="h-4 w-4" />
                  </button>

                  <div className="absolute bottom-3.5 left-5 right-5 flex flex-wrap items-end justify-between gap-2 text-white">
                    <div>
                      <span className="inline-block rounded-full bg-[#F37021] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                        {selectedSession.clubName}
                      </span>
                      <h2 className="mt-1.5 font-display text-lg font-bold leading-snug sm:text-xl">
                        {selectedSession.topic || selectedSession.clubName}
                      </h2>
                    </div>
                  </div>
                </div>

                {/* Event Info Body */}
                <div className="space-y-3.5 p-6">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="flex items-start gap-2.5 rounded-2xl bg-[#FAF9F7] p-3 dark:bg-[#0E1117]">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#F37021]" />
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-black/45 dark:text-white/45">
                          Địa điểm
                        </div>
                        <div className="mt-0.5 text-sm font-semibold text-[#0B0D12] dark:text-white">
                          {selectedSession.location || 'Chưa cập nhật địa điểm'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 rounded-2xl bg-[#FAF9F7] p-3 dark:bg-[#0E1117]">
                      <Users className="mt-0.5 h-4 w-4 shrink-0 text-[#F37021]" />
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-black/45 dark:text-white/45">
                          Số lượng tham gia
                        </div>
                        <div className="mt-0.5 text-sm font-semibold text-[#0B0D12] dark:text-white">
                          {selectedSession.participantCount} học sinh
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 rounded-2xl border border-black/10 px-3.5 py-2.5 text-xs font-semibold text-black/75 dark:border-white/10 dark:text-white/80 sm:text-sm">
                    <Clock className="h-4 w-4 shrink-0 text-[#F37021]" />
                    <span>
                      {formatFullDate(selectedSession.date)} •{' '}
                      {selectedSession.startTime} – {selectedSession.endTime}
                    </span>
                    {selectedSession.type === 'MAKEUP' && (
                      <span className="ml-auto rounded-md bg-orange-50 px-2 py-0.5 text-[11px] font-bold text-[#F37021] dark:bg-[#F37021]/15">
                        Buổi học bù
                      </span>
                    )}
                  </div>

                  {(selectedSession.notes || selectedSession.clubDescription) && (
                    <div className="rounded-2xl bg-[#FAF9F7] p-3.5 text-sm leading-relaxed text-black/75 dark:bg-[#0E1117] dark:text-white/75">
                      {selectedSession.notes || selectedSession.clubDescription}
                    </div>
                  )}

                  {/* Admin / Chủ CLB view: pending unlock requests from teachers */}
                  {isAdmin &&
                    !selectedSession.isEditable &&
                    selectedSession.unlockRequests &&
                    selectedSession.unlockRequests.length > 0 && (
                      <div className="space-y-2 rounded-2xl border border-orange-200 bg-orange-50/70 p-3.5 dark:border-[#F37021]/30 dark:bg-[#F37021]/10">
                        <div className="text-xs font-bold uppercase tracking-wider text-[#F37021]">
                          Yêu cầu mở lại điểm danh ({selectedSession.unlockRequests.length})
                        </div>
                        {selectedSession.unlockRequests.map((req) => (
                          <div
                            key={req.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-2.5 text-xs shadow-2xs dark:bg-[#0E1117]"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="font-bold text-[#0B0D12] dark:text-white">
                                {req.requestedByName}
                              </div>
                              <div className="text-black/65 dark:text-white/65">{req.reason}</div>
                            </div>
                            <button
                              type="button"
                              disabled={unlockingSession}
                              onClick={() =>
                                handleAdminUnlockSession(
                                  `Duyệt yêu cầu của ${req.requestedByName}: ${req.reason}`,
                                )
                              }
                              className="cursor-pointer rounded-lg bg-[#0B0D12] px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-[#F37021] disabled:opacity-50 dark:bg-[#F37021] dark:hover:bg-[#d95f18]"
                            >
                              Duyệt &amp; Mở khóa
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                  {/* Actions (no "Đóng" button) */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-black/10 pt-4 dark:border-white/10">
                    {isAdmin ? (
                      <button
                        type="button"
                        onClick={() => setModalMode('edit')}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-black/10 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B0D12] transition hover:border-black/25 hover:bg-black/[0.03] dark:border-white/15 dark:bg-[#0E1117] dark:text-white dark:hover:bg-white/10"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Chỉnh sửa lịch</span>
                      </button>
                    ) : (
                      <div />
                    )}

                    <div className="flex items-center gap-2">
                      {selectedSession.isEditable ? (
                        canAttend && (
                          <button
                            type="button"
                            onClick={() =>
                              router.push(
                                `/attendance?sessionId=${selectedSession.id}`,
                              )
                            }
                            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#F37021] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#d95f18] sm:text-sm"
                          >
                            <ClipboardCheck className="h-4 w-4" />
                            <span>Điểm danh</span>
                          </button>
                        )
                      ) : isAdmin ? (
                        <button
                          type="button"
                          disabled={unlockingSession}
                          onClick={() => handleAdminUnlockSession()}
                          className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#0B0D12] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#F37021] disabled:opacity-60 sm:text-sm"
                        >
                          <Unlock className="h-4 w-4" />
                          <span>
                            {unlockingSession
                              ? 'Đang mở khóa...'
                              : 'Mở khóa điểm danh'}
                          </span>
                        </button>
                      ) : (
                        canAttend && (
                          <button
                            type="button"
                            onClick={() => {
                              setUnlockReason('');
                              setModalMode('request');
                            }}
                            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#F37021] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#d95f18] sm:text-sm"
                          >
                            <Send className="h-4 w-4" />
                            <span>Yêu cầu</span>
                          </button>
                        )
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : modalMode === 'request' && selectedSession ? (
              /* Request Unlock Popup Form */
              <>
                <div className="flex items-center justify-between border-b border-black/10 px-6 py-4 dark:border-white/10">
                  <h2 className="font-display text-lg font-bold text-[#0B0D12] dark:text-white">
                    Yêu cầu mở lại điểm danh
                  </h2>
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="cursor-pointer rounded-full bg-neutral-200 p-1.5 text-[#0B0D12] transition hover:bg-neutral-300 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
                    aria-label="Đóng"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <form
                  onSubmit={handleSubmitUnlockRequest}
                  className="space-y-4 p-6"
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl bg-[#FAF9F7] p-3 dark:bg-[#0E1117]">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-black/45 dark:text-white/45">
                        Người gửi
                      </div>
                      <div className="mt-0.5 text-xs font-semibold text-[#0B0D12] dark:text-white">
                        {user?.fullName}
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#FAF9F7] p-3 dark:bg-[#0E1117]">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-black/45 dark:text-white/45">
                        Chủ CLB tiếp nhận
                      </div>
                      <div className="mt-0.5 text-xs font-semibold text-[#0B0D12] dark:text-white">
                        {selectedSession.ownerName || 'Quản lý CLB'}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-black/10 px-3.5 py-2.5 text-xs font-semibold text-black/75 dark:border-white/10 dark:text-white/80">
                    {selectedSession.clubName} •{' '}
                    {formatFullDate(selectedSession.date)} (
                    {selectedSession.startTime} – {selectedSession.endTime})
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-black/65 dark:text-white/65">
                      Lý do xin mở lại điểm danh
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={unlockReason}
                      onChange={(e) => setUnlockReason(e.target.value)}
                      placeholder="Nhập lý do chi tiết (tối thiểu 5 ký tự)..."
                      className="w-full rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm text-[#0B0D12] outline-none focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117] dark:text-white dark:placeholder:text-white/40"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-black/10 pt-4 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setModalMode('detail')}
                      className="cursor-pointer rounded-xl border border-black/15 px-4 py-2 text-xs font-semibold text-black/70 transition hover:bg-black/5 dark:border-white/15 dark:text-white/75 dark:hover:bg-white/10"
                    >
                      Quay lại
                    </button>
                    <button
                      type="submit"
                      disabled={submittingRequest}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#F37021] px-5 py-2 text-xs font-bold text-white transition hover:bg-[#d95f18] disabled:opacity-60"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>
                        {submittingRequest ? 'Đang gửi...' : 'Gửi yêu cầu'}
                      </span>
                    </button>
                  </div>
                </form>
              </>
            ) : (
              /* Admin Create / Edit Form */
              <>
                <div className="flex items-center justify-between border-b border-black/10 px-6 py-4 dark:border-white/10">
                  <h2 className="font-display text-lg font-bold text-[#0B0D12] dark:text-white">
                    {modalMode === 'edit'
                      ? 'Chỉnh sửa buổi học'
                      : 'Thêm buổi học mới'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="cursor-pointer rounded-lg p-1.5 text-black/50 transition hover:bg-black/5 hover:text-black dark:text-white/50 dark:hover:bg-white/10 dark:hover:text-white"
                    aria-label="Đóng"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <form onSubmit={handleSaveSession} className="space-y-4 p-6">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-black/65 dark:text-white/65">
                      Câu lạc bộ
                    </label>
                    <AppSelect
                      value={form.clubId}
                      onChange={(val) => setForm({ ...form, clubId: val })}
                      popupMatchSelectWidth
                      className="w-full"
                      options={[
                        { value: '', label: '-- Chọn câu lạc bộ --' },
                        ...clubs.map((club) => ({
                          value: club.id,
                          label: club.name,
                        })),
                      ]}
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-black/65 dark:text-white/65">
                        Ngày
                      </label>
                      <AppDatePicker
                        minDate={modalMode === 'create' ? todayVn : undefined}
                        value={form.date}
                        onChange={(val) =>
                          setForm({ ...form, date: val })
                        }
                        className="w-full"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-black/65 dark:text-white/65">
                        Bắt đầu
                      </label>
                      <input
                        type="time"
                        value={form.startTime}
                        onChange={(e) =>
                          setForm({ ...form, startTime: e.target.value })
                        }
                        required
                        className="w-full rounded-xl border border-black/15 bg-white px-3 py-2 text-sm text-[#0B0D12] outline-none focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117] dark:text-white dark:[color-scheme:dark]"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-black/65 dark:text-white/65">
                        Kết thúc
                      </label>
                      <input
                        type="time"
                        value={form.endTime}
                        onChange={(e) =>
                          setForm({ ...form, endTime: e.target.value })
                        }
                        required
                        className="w-full rounded-xl border border-black/15 bg-white px-3 py-2 text-sm text-[#0B0D12] outline-none focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117] dark:text-white dark:[color-scheme:dark]"
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-black/65 dark:text-white/65">
                        Loại buổi
                      </label>
                      <AppSelect
                        value={form.type}
                        onChange={(val) =>
                          setForm({
                            ...form,
                            type: val as SessionTypeValue,
                          })
                        }
                        popupMatchSelectWidth
                        className="w-full"
                        options={[
                          { value: 'REGULAR', label: 'Lịch định kỳ' },
                          { value: 'MAKEUP', label: 'Buổi học bù' },
                        ]}
                      />
                    </div>

                    {modalMode === 'edit' && (
                      <div>
                        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-black/65 dark:text-white/65">
                          Trạng thái
                        </label>
                        <AppSelect
                          value={form.status}
                          onChange={(val) =>
                            setForm({
                              ...form,
                              status: val as SessionStatusValue,
                            })
                          }
                          popupMatchSelectWidth
                          className="w-full"
                          options={[
                            { value: 'SCHEDULED', label: 'Đã lên lịch' },
                            { value: 'COMPLETED', label: 'Hoàn thành' },
                            { value: 'CANCELLED', label: 'Đã hủy' },
                          ]}
                        />
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-black/65 dark:text-white/65">
                      Chủ đề / Nội dung
                    </label>
                    <input
                      type="text"
                      value={form.topic}
                      onChange={(e) =>
                        setForm({ ...form, topic: e.target.value })
                      }
                      placeholder="Ví dụ: Lập trình cảm biến siêu âm"
                      className="w-full rounded-xl border border-black/15 bg-white px-3.5 py-2 text-sm text-[#0B0D12] outline-none focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117] dark:text-white dark:placeholder:text-white/40"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-black/65 dark:text-white/65">
                      Ghi chú
                    </label>
                    <textarea
                      rows={2}
                      value={form.notes}
                      onChange={(e) =>
                        setForm({ ...form, notes: e.target.value })
                      }
                      placeholder="Ghi chú thêm cho giáo viên hoặc học sinh..."
                      className="w-full rounded-xl border border-black/15 bg-white px-3.5 py-2 text-sm text-[#0B0D12] outline-none focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117] dark:text-white dark:placeholder:text-white/40"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/10 pt-4 dark:border-white/10">
                    <div className="flex items-center gap-2">
                      {modalMode === 'edit' && selectedSession && (
                        <button
                          type="button"
                          onClick={handleDeleteSession}
                          disabled={deleting}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-100 disabled:opacity-50 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{deleting ? 'Đang xóa...' : 'Xóa'}</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {modalMode === 'edit' && (
                        <button
                          type="button"
                          onClick={() => setModalMode('detail')}
                          className="cursor-pointer rounded-xl border border-black/10 px-4 py-2 text-xs font-semibold text-black/70 transition hover:bg-black/5 dark:border-white/15 dark:text-white/75 dark:hover:bg-white/10"
                        >
                          Quay lại
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={saving}
                        className="cursor-pointer rounded-xl bg-[#0B0D12] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#F37021] disabled:opacity-50 dark:bg-[#F37021] dark:hover:bg-[#d95f18]"
                      >
                        {saving
                          ? 'Đang lưu...'
                          : modalMode === 'edit'
                            ? 'Lưu thay đổi'
                            : 'Tạo lịch'}
                      </button>
                    </div>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function SchedulePage() {
  return (
    <DashboardShell hideHeader>
      {(user) => <ScheduleContent user={user} />}
    </DashboardShell>
  );
}
