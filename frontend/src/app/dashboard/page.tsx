'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AuthUser,
  ClubAdminDashboardStats,
  USER_ROLE_LABELS,
  UserRole,
} from '@scms/shared';
import {
  AlertTriangle,
  ArrowUpRight,
  Bus,
  Calendar,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Loader2,
  Sparkles,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import DashboardShell from '@/components/DashboardShell';
import { fetchWithAuth } from '@/lib/api';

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

      <div className="grid flex-1 grid-cols-2 gap-x-4 gap-y-2 text-xs">
        {segments.map((seg) => (
          <div key={seg.label} className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 truncate">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: seg.color }}
              />
              <span className={isDark ? 'text-white/75' : 'text-black/70'}>
                {seg.label}
              </span>
            </span>
            <span className="font-mono font-bold">{seg.value}</span>
          </div>
        ))}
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

  useEffect(() => {
    let active = true;
    const loadStats = async () => {
      try {
        const res = await fetchWithAuth('/schedule/dashboard-stats');
        if (res.ok && active) {
          const data = (await res.json()) as ClubAdminDashboardStats;
          setStats(data);
        }
      } catch {
        // Ignore
      } finally {
        if (active) setLoading(false);
      }
    };
    loadStats();
    return () => {
      active = false;
    };
  }, [user.id]);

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

  return (
    <section className="grid grid-cols-1 gap-4 md:grid-cols-12">
      {/* First Bento Block: Danh sách công việc (Paper Note style, 2-col width x 2-row height) */}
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
              <p className="text-sm font-semibold opacity-60">
                Bạn không có task nào
              </p>
            </div>
          ) : (
            <div className="divide-y divide-amber-900/10 dark:divide-amber-200/10">
              {visibleTasks.map((task) => (
                <Link
                  key={task.id}
                  href={task.href}
                  className="group flex items-start justify-between gap-3 py-3 transition hover:opacity-80"
                >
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
                      <span className="truncate text-xs font-bold sm:text-sm">
                        {task.title}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate pl-4 text-[11px] opacity-65">
                      {task.subtitle}
                    </p>
                  </div>

                  <span className="shrink-0 font-mono text-[11px] font-semibold opacity-55">
                    {formatDueDate(task.dueDate)}
                  </span>
                </Link>
              ))}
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
        <div className="flex items-start justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-black/55 dark:text-white/55">
              Chưa tổ chức học bù
            </div>
            <div className="mt-2 font-display text-3xl font-extrabold text-amber-500">
              {stats.pendingMakeupCount}
            </div>
          </div>
          <CalendarClock className="h-5 w-5 text-amber-500" />
        </div>

        <div className="mt-5 flex items-end justify-between border-t border-black/8 pt-4 dark:border-white/10">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-black/55 dark:text-white/55">
              Vắng ≥ 2 buổi
            </div>
            <div className="mt-1 font-display text-2xl font-extrabold text-red-500">
              {stats.absentTwoPlusCount}
            </div>
          </div>
          <AlertTriangle className="h-5 w-5 text-red-500" />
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

      {/* Bottom Row: 5 + 7 = 12 */}
      <div
        className={`flex flex-col justify-between rounded-2xl border p-6 md:col-span-5 ${cardClass}`}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-black/55 dark:text-white/55">
            Tỷ lệ chuyên cần TB
          </span>
          <Sparkles className="h-4 w-4 text-[#F37021]" />
        </div>
        <div className="mt-4">
          <AttendanceDonutChart stats={stats} isDark={isDark} />
        </div>
      </div>

      <div
        className={`flex flex-col justify-between rounded-2xl border p-6 md:col-span-7 ${cardClass}`}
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

        <div className="mt-4 space-y-3.5">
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
