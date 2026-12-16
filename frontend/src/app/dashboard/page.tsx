'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AuthUser,
  ClubAdminDashboardStats,
  PendingMakeupSessionItem,
  USER_ROLE_LABELS,
  UserRole,
} from '@scms/shared';
import {
  AlertTriangle,
  ArrowUpRight,
  Bus,
  Calendar,
  CalendarClock,
  CalendarX2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  Loader2,
  MapPin,
  Sparkles,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import AppDatePicker from '@/components/AppDatePicker';
import DashboardShell from '@/components/DashboardShell';
import { fetchWithAuth } from '@/lib/api';
import { useNotify } from '@/lib/useNotify';

interface QuickCard {
  href: string;
  title: string;
  icon: React.ReactNode;
  roles: UserRole[];
}

const QUICK_CARDS: QuickCard[] = [
  {
    href: '/schedule',
    title: 'Lịch trình & Điểm danh',
    icon: <Calendar className="h-5 w-5 text-[#F37021]" />,
    roles: [UserRole.CLUB_TEACHER],
  },
  {
    href: '/homeroom/absence',
    title: 'Báo vắng trực tiếp',
    icon: <UserX className="h-5 w-5 text-[#F37021]" />,
    roles: [
      UserRole.HOMEROOM_TEACHER,
      UserRole.TRANSPORT_STAFF,
      UserRole.MEDIA_STAFF,
    ],
  },
  {
    href: '/homeroom/students',
    title: 'Học sinh CLB lớp',
    icon: <Users className="h-5 w-5 text-[#F37021]" />,
    roles: [
      UserRole.HOMEROOM_TEACHER,
      UserRole.TRANSPORT_STAFF,
      UserRole.MEDIA_STAFF,
    ],
  },
  {
    href: '/homeroom/schedule',
    title: 'Lịch CLB của lớp',
    icon: <UserCheck className="h-5 w-5 text-[#F37021]" />,
    roles: [
      UserRole.HOMEROOM_TEACHER,
      UserRole.TRANSPORT_STAFF,
      UserRole.MEDIA_STAFF,
    ],
  },
];

const SPAN_CLASS_MAP: Record<number, string> = {
  3: 'md:col-span-3',
  4: 'md:col-span-4',
  5: 'md:col-span-5',
  6: 'md:col-span-6',
  7: 'md:col-span-7',
  8: 'md:col-span-8',
  12: 'md:col-span-12',
};

function getBentoSpan(idx: number, total: number): string {
  if (total === 1) return SPAN_CLASS_MAP[12];
  if (total === 2) return SPAN_CLASS_MAP[idx === 0 ? 7 : 5];
  if (total === 3) {
    const spans = [5, 4, 3];
    return SPAN_CLASS_MAP[spans[idx]];
  }
  if (total === 4) {
    if (idx < 3) {
      const spans = [5, 4, 3];
      return SPAN_CLASS_MAP[spans[idx]];
    }
    return SPAN_CLASS_MAP[12];
  }
  const spans = [5, 3, 4, 4, 8];
  return SPAN_CLASS_MAP[spans[idx % spans.length]];
}

function getTimeGreeting(): string {
  const vnHour = new Date(Date.now() + 7 * 3600_000).getUTCHours();
  if (vnHour >= 5 && vnHour < 11) return 'Chào buổi sáng';
  if (vnHour >= 11 && vnHour < 14) return 'Chào buổi trưa';
  if (vnHour >= 14 && vnHour < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

function formatDueDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function AttendanceDonutChart({
  stats,
  isDark,
}: {
  stats: ClubAdminDashboardStats;
  isDark: boolean;
}) {
  const { PRESENT, LATE, ABSENT_EXCUSED, ABSENT_UNEXCUSED } =
    stats.attendanceBreakdown;
  const total = PRESENT + LATE + ABSENT_EXCUSED + ABSENT_UNEXCUSED;

  const segments = [
    { label: 'Có mặt', value: PRESENT, color: '#10B981' },
    { label: 'Đi muộn', value: LATE, color: '#F59E0B' },
    { label: 'Vắng có phép', value: ABSENT_EXCUSED, color: '#0EA5E9' },
    { label: 'Vắng không phép', value: ABSENT_UNEXCUSED, color: '#EF4444' },
  ];

  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="relative h-28 w-28 shrink-0">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)'}
            strokeWidth="12"
          />
          {total > 0 &&
            segments.map((seg) => {
              if (seg.value === 0) return null;
              const segLen = (seg.value / total) * circumference;
              const dashArray = `${segLen} ${circumference - segLen}`;
              const dashOffset = -offset;
              offset += segLen;
              return (
                <circle
                  key={seg.label}
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="12"
                  strokeDasharray={dashArray}
                  strokeDashoffset={dashOffset}
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-xl font-extrabold">
            {stats.avgAttendanceRate}%
          </span>
        </div>
      </div>

      <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-4">
        {segments.map((seg) => {
          const pct =
            total > 0 ? Math.round((seg.value / total) * 1000) / 10 : 0;
          return (
            <div
              key={seg.label}
              className={`rounded-xl border px-4 py-3 ${
                isDark
                  ? 'border-white/10 bg-[#0E1117]'
                  : 'border-black/8 bg-[#FAF9F7]'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: seg.color }}
                />
                <span className={isDark ? 'text-white/70' : 'text-black/65'}>
                  {seg.label}
                </span>
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <span className="font-display text-xl font-extrabold">
                  {seg.value}
                </span>
                <span className="font-mono text-[11px] font-semibold opacity-60">
                  {pct}%
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ClubAdminBentoSection({
  user,
  isDark,
}: {
  user: AuthUser;
  isDark: boolean;
}) {
  const [stats, setStats] = useState<ClubAdminDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAllTasks, setShowAllTasks] = useState(false);

  // Makeup scheduling modal state
  const [makeupTarget, setMakeupTarget] =
    useState<PendingMakeupSessionItem | null>(null);
  const [makeupDate, setMakeupDate] = useState(() =>
    new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10),
  );
  const [makeupStartTime, setMakeupStartTime] = useState('16:10');
  const [makeupEndTime, setMakeupEndTime] = useState('17:30');
  const [makeupTopic, setMakeupTopic] = useState('');
  const [makeupNotes, setMakeupNotes] = useState('');
  const [submittingMakeup, setSubmittingMakeup] = useState(false);

  const [notifyApi, contextHolder] = useNotify();

  const loadStats = useCallback(async () => {
    try {
      const res = await fetchWithAuth('/schedule/dashboard-stats');
      if (res.ok) {
        const data = (await res.json()) as ClubAdminDashboardStats;
        setStats(data);
      }
    } catch {
      // Ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [user.id, loadStats]);

  const openMakeupModal = (item: PendingMakeupSessionItem) => {
    setMakeupTarget(item);
    setMakeupDate(
      new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10),
    );
    setMakeupStartTime(item.startTime || '16:10');
    setMakeupEndTime(item.endTime || '17:30');
    setMakeupTopic(`Học bù buổi ngày ${item.date}`);
    setMakeupNotes('');
  };

  const handleScheduleMakeup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!makeupTarget) return;
    setSubmittingMakeup(true);
    try {
      const res = await fetchWithAuth('/schedule/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clubId: makeupTarget.clubId,
          date: makeupDate,
          startTime: makeupStartTime,
          endTime: makeupEndTime,
          type: 'MAKEUP',
          topic: makeupTopic.trim() || `Học bù buổi ngày ${makeupTarget.date}`,
          notes: makeupNotes.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message || 'Không thể xếp lịch học bù.');
      }
      notifyApi.success({
        title: 'Đã xếp lịch học bù',
        description: `${makeupTarget.clubName} • Ngày ${makeupDate} (${makeupStartTime} - ${makeupEndTime})`,
        placement: 'topRight',
      });
      setMakeupTarget(null);
      await loadStats();
    } catch (err) {
      notifyApi.error({
        title: 'Xếp lịch thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setSubmittingMakeup(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-black/10 bg-white py-14 dark:border-white/10 dark:bg-[#161B22]">
        <Loader2 className="h-6 w-6 animate-spin text-[#F37021]" />
      </div>
    );
  }

  if (!stats) return null;

  const maxClubCount = Math.max(
    1,
    ...stats.clubStats.map((c) => Math.max(c.studentCount, c.sessionCount)),
  );
  const busRatio =
    stats.totalStudentsCount > 0
      ? Math.round((stats.busStudentsCount / stats.totalStudentsCount) * 100)
      : 0;

  const cardClass = isDark
    ? 'border-white/10 bg-[#161B22]'
    : 'border-black/10 bg-white';

  const visibleTasks = showAllTasks ? stats.tasks : stats.tasks.slice(0, 5);
  const pendingMakeupList = stats.pendingMakeupSessions || [];

  return (
    <section className="grid grid-cols-1 gap-4 md:grid-cols-12">
      {contextHolder}

      {/* Top Full-Width Compact Card: Tỷ lệ chuyên cần TB */}
      <div
        className={`flex flex-col justify-between gap-4 rounded-2xl border p-6 md:col-span-12 ${cardClass}`}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-black/55 dark:text-white/55">
            Tỷ lệ chuyên cần trung bình toàn trường
          </span>
          <Sparkles className="h-4 w-4 text-[#F37021]" />
        </div>
        <AttendanceDonutChart stats={stats} isDark={isDark} />
      </div>

      {/* Bento Block: Danh sách công việc (Paper Note style, 6-col x 2-row) */}
      <div
        className={`flex flex-col justify-between rounded-2xl border p-6 md:col-span-6 md:row-span-2 ${
          isDark
            ? 'border-amber-500/25 bg-[#1B1914] text-white'
            : 'border-amber-200/90 bg-[#FFFBEB] text-[#0B0D12]'
        }`}
      >
        <div>
          <div className="flex items-center border-b border-amber-900/15 pb-3 dark:border-amber-200/15">
            <div className="flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-[#F37021]" />
              <h2 className="font-display text-sm font-extrabold uppercase tracking-wider">
                Danh sách công việc
              </h2>
            </div>
          </div>

          {stats.tasks.length === 0 ? (
            <div className="flex min-h-[220px] flex-col items-center justify-center text-center">
              <p className="text-sm font-semibold text-black/60 dark:text-white/60">
                Bạn không có task nào
              </p>
            </div>
          ) : (
            <div className="divide-y divide-amber-900/10 dark:divide-amber-200/10">
              {visibleTasks.map((task) => {
                const matchedMakeup = pendingMakeupList.find(
                  (m) => `makeup-${m.id}` === task.id,
                );
                const rowClass =
                  'group -mx-2 flex items-start justify-between gap-3 rounded-lg px-2 py-3 transition hover:bg-amber-900/[0.06] dark:hover:bg-white/[0.05]';

                const innerContent = (
                  <>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            task.priority === 'HIGH'
                              ? 'bg-red-500'
                              : task.priority === 'MEDIUM'
                                ? 'bg-[#F37021]'
                                : 'bg-sky-500'
                          }`}
                        />
                        <span className="truncate text-xs font-bold text-[#0B0D12] dark:text-white sm:text-sm">
                          {task.title}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate pl-4 text-[11px] text-black/65 dark:text-white/65">
                        {task.subtitle}
                      </p>
                    </div>

                    <span className="shrink-0 font-mono text-[11px] font-semibold text-black/55 dark:text-white/55">
                      {formatDueDate(task.dueDate)}
                    </span>
                  </>
                );

                if (matchedMakeup) {
                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => openMakeupModal(matchedMakeup)}
                      className={`${rowClass} w-[calc(100%+1rem)] cursor-pointer text-left`}
                    >
                      {innerContent}
                    </button>
                  );
                }

                return (
                  <Link key={task.id} href={task.href} className={rowClass}>
                    {innerContent}
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {stats.tasks.length > 5 && (
          <div className="mt-3 border-t border-amber-900/15 pt-3 dark:border-amber-200/15">
            <button
              type="button"
              onClick={() => setShowAllTasks((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-[#F37021] hover:underline"
            >
              {showAllTasks ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span>Thu gọn</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span>Xem thêm ({stats.tasks.length - 5})</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Right Column beside Note Row 1: 3 + 3 = 6 */}
      <div
        className={`flex flex-col justify-between rounded-2xl border p-6 md:col-span-3 ${cardClass}`}
      >
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-black/55 dark:text-white/55">
            CLB đang hoạt động
          </div>
          <div className="mt-2 font-display text-3xl font-extrabold text-[#F37021]">
            {stats.activeClubsCount}
          </div>
        </div>

        <div className="mt-5 border-t border-black/8 pt-4 dark:border-white/10">
          <div className="text-xs font-bold uppercase tracking-wider text-black/55 dark:text-white/55">
            Tổng số buổi học
          </div>
          <div className="mt-1 font-display text-2xl font-extrabold">
            {stats.totalSessionsCount}
          </div>
        </div>
      </div>

      <div
        className={`flex flex-col justify-between rounded-2xl border p-6 md:col-span-3 ${cardClass}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-black/55 dark:text-white/55">
              Chưa tổ chức học bù
            </div>
            <div className="mt-2 font-display text-3xl font-extrabold text-amber-500">
              {stats.pendingMakeupCount}
            </div>
            <a
              href="#makeup-section"
              className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-[#F37021] hover:underline"
            >
              <span>Xếp lịch học bù</span>
              <ArrowUpRight className="h-3 w-3" />
            </a>
          </div>
          <CalendarClock className="h-5 w-5 shrink-0 text-amber-500" />
        </div>

        <div className="mt-4 flex items-end justify-between border-t border-black/8 pt-4 dark:border-white/10">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-black/55 dark:text-white/55">
              Vắng ≥ 2 buổi
            </div>
            <div className="mt-1 font-display text-2xl font-extrabold text-red-500">
              {stats.absentTwoPlusCount}
            </div>
          </div>
          <Link
            href="/club-admin/reports"
            className="inline-flex items-center gap-1 rounded-lg bg-red-500/10 px-2.5 py-1 text-[11px] font-bold text-red-600 transition hover:bg-red-500 hover:text-white dark:text-red-400"
          >
            <span>Chi tiết</span>
            <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      {/* Right Column beside Note Row 2: 6 */}
      <div
        className={`flex flex-col justify-between rounded-2xl border p-6 md:col-span-6 ${cardClass}`}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-black/55 dark:text-white/55">
              Tổng số học sinh tham gia
            </div>
            <div className="mt-2 font-display text-3xl font-extrabold">
              {stats.totalStudentsCount}
            </div>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 dark:bg-[#F37021]/15">
            <Users className="h-5 w-5 text-[#F37021]" />
          </span>
        </div>

        <div className="mt-5 space-y-2 border-t border-black/8 pt-4 dark:border-white/10">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="flex items-center gap-1.5 text-black/70 dark:text-white/75">
              <Bus className="h-4 w-4 text-[#F37021]" />
              <span>HS CLB đăng ký xe tuyến</span>
            </span>
            <span className="font-mono font-bold">
              {stats.busStudentsCount} ({busRatio}%)
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/10">
            <div
              className="h-full rounded-full bg-[#F37021] transition-all duration-500"
              style={{ width: `${busRatio}%` }}
            />
          </div>
        </div>
      </div>

      {/* Makeup Scheduling Section: Buổi CLB nghỉ học chưa tổ chức học bù */}
      <div
        id="makeup-section"
        className={`rounded-2xl border p-6 md:col-span-12 ${cardClass}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/8 pb-4 dark:border-white/10">
          <div className="flex items-start gap-2.5">
            <CalendarX2 className="mt-0.5 h-5 w-5 shrink-0 text-[#F37021]" />
            <div>
              <h2 className="font-display text-base font-extrabold text-[#0B0D12] dark:text-white">
                Buổi CLB nghỉ học chưa tổ chức học bù
              </h2>
              <p className="mt-0.5 text-xs text-black/55 dark:text-white/55">
                Theo dõi các buổi bị hủy/nghỉ học hoặc lịch học bù để sắp xếp kịp thời
              </p>
            </div>
          </div>
          <Link
            href="/schedule"
            className="inline-flex items-center gap-1 text-xs font-bold text-[#F37021] hover:underline"
          >
            <span>Mở lịch học</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {pendingMakeupList.length === 0 ? (
          <div className="py-8 text-center text-xs font-medium text-black/50 dark:text-white/50">
            Hiện chưa có buổi nghỉ nào cần xếp lịch học bù.
          </div>
        ) : (
          <div className="divide-y divide-black/8 dark:divide-white/10">
            {pendingMakeupList.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-4 py-4"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                    <span className="font-mono font-bold text-red-500">
                      {item.date}
                    </span>
                    <span className="text-black/30 dark:text-white/30">•</span>
                    <span className="font-bold text-[#0B0D12] dark:text-white">
                      {item.clubName}
                    </span>
                    <span className="rounded-md bg-black/[0.05] px-2 py-0.5 font-mono text-[10px] font-bold text-black/60 dark:bg-white/10 dark:text-white/65">
                      {item.clubCode}
                    </span>
                  </div>
                  <p className="text-xs text-black/70 dark:text-white/70">
                    Lý do: {item.reason}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-black/50 dark:text-white/50">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {item.startTime}–{item.endTime}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      {item.location}
                    </span>
                    {item.teacherName && <span>GV: {item.teacherName}</span>}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openMakeupModal(item)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#F37021]/40 bg-orange-50/70 px-3.5 py-2 text-xs font-bold text-[#F37021] transition hover:bg-[#F37021] hover:text-white dark:border-[#F37021]/40 dark:bg-[#F37021]/10 dark:hover:bg-[#F37021]"
                >
                  <CalendarClock className="h-3.5 w-3.5" />
                  <span>Xếp lịch học bù</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Club Bar Chart (bounded scrollable height) */}
      <div
        className={`flex flex-col justify-between rounded-2xl border p-6 md:col-span-12 ${cardClass}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-black/55 dark:text-white/55">
            Biểu đồ theo Câu lạc bộ
          </span>
          <div className="flex items-center gap-4 text-[11px] font-semibold">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#F37021]" />
              Học sinh
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
              Buổi học
            </span>
          </div>
        </div>

        <div className="mt-4 max-h-[380px] space-y-3.5 overflow-y-auto pr-2">
          {stats.clubStats.length === 0 ? (
            <div className="py-6 text-center text-xs opacity-50">
              Chưa có dữ liệu câu lạc bộ
            </div>
          ) : (
            stats.clubStats.map((club) => {
              const studentPct = Math.round(
                (club.studentCount / maxClubCount) * 100,
              );
              const sessionPct = Math.round(
                (club.sessionCount / maxClubCount) * 100,
              );
              return (
                <div key={club.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="truncate">{club.name}</span>
                    <span className="shrink-0 font-mono text-[11px] opacity-65">
                      {club.studentCount} HS • {club.sessionCount} buổi
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-black/[0.05] dark:bg-white/10">
                      <div
                        className="h-full rounded-full bg-[#F37021]"
                        style={{ width: `${Math.max(4, studentPct)}%` }}
                      />
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-black/[0.05] dark:bg-white/10">
                      <div
                        className="h-full rounded-full bg-sky-500"
                        style={{ width: `${Math.max(4, sessionPct)}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Modal Xếp lịch học bù */}
      {makeupTarget && (
        <div
          onClick={() => setMakeupTarget(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-3xl border border-black/10 bg-white text-[#0B0D12] shadow-2xl dark:border-white/10 dark:bg-[#161B22] dark:text-white"
          >
            <div className="flex items-center justify-between border-b border-black/10 px-6 py-4 dark:border-white/10">
              <h3 className="font-display text-lg font-bold">
                Xếp lịch học bù
              </h3>
              <button
                type="button"
                onClick={() => setMakeupTarget(null)}
                aria-label="Đóng"
                className="cursor-pointer rounded-full bg-neutral-200 p-1.5 text-[#0B0D12] transition hover:bg-neutral-300 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleScheduleMakeup} className="space-y-4 p-6">
              <div className="rounded-xl border border-black/10 bg-[#FAF9F7] p-3.5 text-xs dark:border-white/10 dark:bg-[#0E1117]">
                <div className="font-bold text-[#F37021]">
                  {makeupTarget.clubName}
                </div>
                <div className="mt-1 text-black/65 dark:text-white/65">
                  Buổi gốc: {makeupTarget.date} • {makeupTarget.reason}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-black/60 dark:text-white/60">
                  Ngày học bù
                </label>
                <AppDatePicker
                  value={makeupDate}
                  onChange={(val) => {
                    if (val) setMakeupDate(val);
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-black/60 dark:text-white/60">
                    Giờ bắt đầu
                  </label>
                  <input
                    type="time"
                    required
                    value={makeupStartTime}
                    onChange={(e) => setMakeupStartTime(e.target.value)}
                    className="w-full rounded-xl border border-black/15 bg-[#FAF9F7] px-3 py-2 text-sm text-[#0B0D12] outline-none focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117] dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-black/60 dark:text-white/60">
                    Giờ kết thúc
                  </label>
                  <input
                    type="time"
                    required
                    value={makeupEndTime}
                    onChange={(e) => setMakeupEndTime(e.target.value)}
                    className="w-full rounded-xl border border-black/15 bg-[#FAF9F7] px-3 py-2 text-sm text-[#0B0D12] outline-none focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117] dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-black/60 dark:text-white/60">
                  Nội dung / Chủ đề buổi bù
                </label>
                <input
                  type="text"
                  value={makeupTopic}
                  onChange={(e) => setMakeupTopic(e.target.value)}
                  placeholder="Nhập chủ đề buổi học bù..."
                  className="w-full rounded-xl border border-black/15 bg-[#FAF9F7] px-3.5 py-2 text-sm text-[#0B0D12] placeholder:text-black/40 outline-none focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117] dark:text-white dark:placeholder:text-white/35"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-black/60 dark:text-white/60">
                  Ghi chú gửi giáo viên
                </label>
                <textarea
                  rows={2}
                  value={makeupNotes}
                  onChange={(e) => setMakeupNotes(e.target.value)}
                  placeholder="Phòng học, dặn dò thêm (tuỳ chọn)..."
                  className="w-full rounded-xl border border-black/15 bg-[#FAF9F7] px-3.5 py-2 text-sm text-[#0B0D12] placeholder:text-black/40 outline-none focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117] dark:text-white dark:placeholder:text-white/35"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-black/10 pt-4 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setMakeupTarget(null)}
                  className="cursor-pointer rounded-xl border border-black/15 px-4 py-2 text-xs font-bold text-[#0B0D12] transition hover:bg-black/5 dark:border-white/15 dark:text-white dark:hover:bg-white/10"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submittingMakeup}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#F37021] px-5 py-2 text-xs font-bold text-white transition hover:bg-[#d95f18] disabled:opacity-60"
                >
                  <CalendarClock className="h-3.5 w-3.5" />
                  <span>{submittingMakeup ? 'Đang lưu...' : 'Xác nhận xếp lịch'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

export default function DashboardPage() {
  const greeting = getTimeGreeting();

  return (
    <DashboardShell hideHeader>
      {(user, theme) => {
        const isDark = theme === 'dark';
        const isClubAdminOrSuper =
          user.role === UserRole.CLUB_ADMIN ||
          user.role === UserRole.SUPER_ADMIN;
        const cards = QUICK_CARDS.filter((c) => c.roles.includes(user.role));

        return (
          <div className="mx-auto max-w-6xl space-y-6 pt-2">
            <section>
              <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
                {greeting}, {user.fullName}
              </h1>
            </section>

            {isClubAdminOrSuper ? (
              <ClubAdminBentoSection user={user} isDark={isDark} />
            ) : (
              <section className="grid grid-cols-1 gap-4 md:grid-cols-12">
                {cards.map((card, idx) => (
                  <Link
                    key={card.href}
                    href={card.href}
                    className={`group flex min-h-[144px] flex-col justify-between rounded-2xl border p-6 transition hover:border-[#F37021] ${getBentoSpan(
                      idx,
                      cards.length,
                    )} ${
                      isDark
                        ? 'border-white/10 bg-[#161B22] hover:bg-[#1C212B]'
                        : 'border-black/10 bg-white hover:bg-orange-50/15'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                          isDark ? 'bg-[#F37021]/15' : 'bg-orange-50'
                        }`}
                      >
                        {card.icon}
                      </span>
                      <ArrowUpRight
                        className={`h-4 w-4 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#F37021] ${
                          isDark ? 'text-white/30' : 'text-black/30'
                        }`}
                      />
                    </div>

                    <h2
                      className={`mt-6 font-display text-lg font-bold ${
                        isDark ? 'text-white' : 'text-[#0B0D12]'
                      }`}
                    >
                      {card.title}
                    </h2>
                  </Link>
                ))}
              </section>
            )}
          </div>
        );
      }}
    </DashboardShell>
  );
}
