'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { ClubDetailResponse, USER_ROLE_LABELS } from '@scms/shared';
import {
  CalendarClock,
  Download,
  ImageIcon,
  MapPin,
  Users,
} from 'lucide-react';
import BackButton from '@/components/BackButton';
import DashboardShell from '@/components/DashboardShell';
import ExpandableSearch from '@/components/ExpandableSearch';
import { fetchWithAuth } from '@/lib/api';
import { useNotify } from '@/lib/useNotify';

type ClubTabKey =
  | 'overview'
  | 'students'
  | 'sessions'
  | 'attendance'
  | 'evaluations'
  | 'stats'
  | 'media'
  | 'report';

const TABS: { key: ClubTabKey; label: string }[] = [
  { key: 'overview', label: 'Tổng quan' },
  { key: 'students', label: 'Học sinh' },
  { key: 'sessions', label: 'Lịch hoạt động' },
  { key: 'attendance', label: 'Điểm danh' },
  { key: 'evaluations', label: 'Nhận xét' },
  { key: 'stats', label: 'Thống kê' },
  { key: 'media', label: 'Hình ảnh hoạt động' },
  { key: 'report', label: 'Báo cáo' },
];

const ATTENDANCE_BADGE: Record<string, { label: string; cls: string }> = {
  PRESENT: {
    label: 'Có mặt',
    cls: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400',
  },
  LATE: {
    label: 'Đi muộn',
    cls: 'bg-amber-500/12 text-amber-700 dark:text-amber-400',
  },
  ABSENT_EXCUSED: {
    label: 'Vắng có phép',
    cls: 'bg-sky-500/12 text-sky-700 dark:text-sky-400',
  },
  ABSENT_UNEXCUSED: {
    label: 'Vắng không phép',
    cls: 'bg-red-500/12 text-red-700 dark:text-red-400',
  },
};

const SESSION_STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  SCHEDULED: {
    label: 'Đã lên lịch',
    cls: 'bg-sky-500/12 text-sky-700 dark:text-sky-400',
  },
  COMPLETED: {
    label: 'Hoàn thành',
    cls: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400',
  },
  CANCELLED: {
    label: 'Đã hủy',
    cls: 'bg-neutral-500/15 text-neutral-600 dark:text-neutral-400',
  },
};

function formatVnDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-');
  return d && m && y ? `${d}/${m}/${y}` : dateStr;
}

export default function ClubDetailPage() {
  const params = useParams<{ id: string }>();
  const clubId = params?.id;

  const [detail, setDetail] = useState<ClubDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ClubTabKey>('overview');
  const [studentSearch, setStudentSearch] = useState('');
  const [notifyApi, contextHolder] = useNotify();

  const loadDetail = useCallback(async () => {
    if (!clubId) return;
    setLoading(true);
    try {
      const res = await fetchWithAuth(`/schedule/clubs/${clubId}/detail`);
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message || 'Không thể tải chi tiết câu lạc bộ.');
      }
      const data = (await res.json()) as ClubDetailResponse;
      setDetail(data);
    } catch (err) {
      notifyApi.error({
        title: 'Lỗi tải chi tiết CLB',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setLoading(false);
    }
  }, [clubId, notifyApi]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const filteredStudents = useMemo(() => {
    if (!detail) return [];
    const q = studentSearch.trim().toLowerCase();
    if (!q) return detail.students;
    return detail.students.filter(
      (s) =>
        s.mshs.toLowerCase().includes(q) ||
        s.fullName.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q),
    );
  }, [detail, studentSearch]);

  const evaluations = useMemo(
    () =>
      (detail?.attendanceRecords || []).filter(
        (r) => r.teacherNote && r.teacherNote.trim().length > 0,
      ),
    [detail],
  );

  const exportCsvReport = () => {
    if (!detail) return;
    const headers = ['MSHS', 'Ho ten', 'Lop', 'Phu huynh', 'SDT', 'Email'];
    const rows = detail.students.map((s) => [
      s.mshs,
      s.fullName,
      s.className,
      s.parentName,
      s.parentPhone,
      s.parentEmail || '',
    ]);
    const csv = [headers, ...rows]
      .map((line) =>
        line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','),
      )
      .join('\n');
    const blob = new Blob([`\uFEFF${csv}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bao-cao-${detail.club.code}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <DashboardShell hideHeader>
      {() => (
        <div className="mx-auto max-w-6xl space-y-6 pt-2">
          {contextHolder}

          {loading ? (
            <div className="animate-pulse space-y-6">
              <div className="space-y-3">
                <div className="h-8 w-24 rounded-full bg-black/[0.07] dark:bg-white/[0.08]" />
                <div className="h-9 w-72 rounded bg-black/[0.08] dark:bg-white/[0.08]" />
                <div className="h-4 w-96 rounded bg-black/[0.05] dark:bg-white/[0.05]" />
              </div>
              <div className="flex gap-6 border-b border-black/10 pb-3 dark:border-white/10">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-4 w-20 rounded bg-black/[0.07] dark:bg-white/[0.08]"
                  />
                ))}
              </div>
              <div className="grid gap-4 sm:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-28 rounded-2xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#161B22]"
                  />
                ))}
              </div>
            </div>
          ) : !detail ? (
            <div className="rounded-2xl border border-black/10 bg-white p-12 text-center text-sm text-black/55 dark:border-white/10 dark:bg-[#161B22] dark:text-white/55">
              Không tìm thấy thông tin câu lạc bộ.
            </div>
          ) : (
            <>
              {/* Header */}
              <div className="space-y-3">
                <BackButton href="/clubs" label="Danh sách CLB" />

                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="rounded-lg bg-[#F37021]/12 px-2.5 py-1 font-mono text-xs font-bold text-[#F37021]">
                        {detail.club.code}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-black/55 dark:text-white/60">
                        <MapPin className="h-3.5 w-3.5 text-[#F37021]" />
                        {detail.club.location || 'Chưa cập nhật địa điểm'}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-black/55 dark:text-white/60">
                        <CalendarClock className="h-3.5 w-3.5 text-[#F37021]" />
                        {detail.club.scheduleRule || 'Theo lịch tuần'}
                      </span>
                    </div>
                    <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#0B0D12] dark:text-white sm:text-4xl">
                      {detail.club.name}
                    </h1>
                  </div>
                </div>
              </div>

              {/* Clean Underline Tab Bar */}
              <div className="overflow-x-auto border-b border-black/10 dark:border-white/10">
                <nav className="flex min-w-max items-center gap-6" aria-label="Tab chi tiết CLB">
                  {TABS.map((tab) => {
                    const active = activeTab === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setActiveTab(tab.key)}
                        className={`relative cursor-pointer whitespace-nowrap pb-3 text-sm font-semibold transition ${
                          active
                            ? 'text-[#F37021]'
                            : 'text-black/55 hover:text-[#0B0D12] dark:text-white/60 dark:hover:text-white'
                        }`}
                      >
                        {tab.label}
                        {active && (
                          <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#F37021]" />
                        )}
                      </button>
                    );
                  })}
                </nav>
              </div>

              {/* Tab 1: Tổng quan */}
              {activeTab === 'overview' && (
                <div className="space-y-6">
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {[
                      {
                        label: 'Học sinh tham gia',
                        value: `${detail.stats.totalStudents}/${detail.club.maxCapacity}`,
                      },
                      {
                        label: 'Tổng buổi sinh hoạt',
                        value: String(detail.stats.totalSessions),
                      },
                      {
                        label: 'Buổi đã hoàn thành',
                        value: String(detail.stats.completedSessions),
                      },
                      {
                        label: 'Tỷ lệ chuyên cần',
                        value: `${detail.stats.attendanceRate}%`,
                        accent: true,
                      },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-[#161B22]"
                      >
                        <div className="text-xs font-semibold text-black/55 dark:text-white/55">
                          {stat.label}
                        </div>
                        <div
                          className={`mt-2 font-display text-2xl font-extrabold tabular-nums ${
                            stat.accent
                              ? 'text-[#F37021]'
                              : 'text-[#0B0D12] dark:text-white'
                          }`}
                        >
                          {stat.value}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="grid gap-5 lg:grid-cols-3">
                    <div className="rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-[#161B22] lg:col-span-2">
                      <h2 className="font-display text-base font-bold text-[#0B0D12] dark:text-white">
                        Giới thiệu &amp; Định hướng hoạt động
                      </h2>
                      <p className="mt-2.5 text-sm leading-relaxed text-black/70 dark:text-white/70">
                        {detail.club.description ||
                          'Chưa có mô tả chi tiết cho câu lạc bộ này.'}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-[#161B22]">
                      <h2 className="font-display text-base font-bold text-[#0B0D12] dark:text-white">
                        Giáo viên phụ trách ({detail.club.teachers.length})
                      </h2>
                      <div className="mt-3 space-y-2.5">
                        {detail.club.teachers.length === 0 ? (
                          <div className="text-xs text-black/50 dark:text-white/50">
                            Chưa phân công giáo viên.
                          </div>
                        ) : (
                          detail.club.teachers.map((t) => (
                            <div
                              key={t.id}
                              className="flex items-center justify-between rounded-xl bg-[#FAF9F7] px-3 py-2.5 dark:bg-[#0E1117]"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 text-xs font-bold text-[#0B0D12] dark:text-white">
                                  <span className="truncate">{t.fullName}</span>
                                </div>
                                <div className="truncate text-[11px] text-black/50 dark:text-white/50">
                                  {USER_ROLE_LABELS[t.role] || t.role}
                                </div>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 2: Học sinh */}
              {activeTab === 'students' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex items-center gap-2 text-sm font-semibold text-black/70 dark:text-white/70">
                      <Users className="h-4 w-4 text-[#F37021]" />
                      <span>Tổng {filteredStudents.length} học sinh</span>
                    </div>
                    <ExpandableSearch
                      value={studentSearch}
                      onChange={setStudentSearch}
                      placeholder="Tìm MSHS, họ tên, lớp..."
                    />
                  </div>

                  <div className="overflow-hidden rounded-2xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#161B22]">
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-black/10 bg-[#FAF9F7] text-xs font-bold uppercase tracking-wider text-black/65 dark:border-white/10 dark:bg-[#0E1117] dark:text-white/65">
                            <th className="px-5 py-3.5">MSHS</th>
                            <th className="px-5 py-3.5">Họ và tên</th>
                            <th className="px-5 py-3.5">Lớp</th>
                            <th className="px-5 py-3.5">Phụ huynh</th>
                            <th className="px-5 py-3.5">Liên hệ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/5 dark:divide-white/10">
                          {filteredStudents.map((st) => (
                            <tr
                              key={st.id}
                              className="hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
                            >
                              <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-bold text-[#F37021]">
                                {st.mshs}
                              </td>
                              <td className="whitespace-nowrap px-5 py-3.5 font-semibold text-[#0B0D12] dark:text-white">
                                {st.fullName}
                              </td>
                              <td className="whitespace-nowrap px-5 py-3.5 text-xs font-semibold">
                                {st.className}
                              </td>
                              <td className="whitespace-nowrap px-5 py-3.5 text-xs">
                                {st.parentName}
                              </td>
                              <td className="whitespace-nowrap px-5 py-3.5 text-xs text-black/65 dark:text-white/65">
                                <div>{st.parentPhone}</div>
                                {st.parentEmail && (
                                  <div className="text-[11px] opacity-75">
                                    {st.parentEmail}
                                  </div>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 3: Lịch hoạt động */}
              {activeTab === 'sessions' && (
                <div className="overflow-hidden rounded-2xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#161B22]">
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-black/10 bg-[#FAF9F7] text-xs font-bold uppercase tracking-wider text-black/65 dark:border-white/10 dark:bg-[#0E1117] dark:text-white/65">
                          <th className="px-5 py-3.5">Ngày</th>
                          <th className="px-5 py-3.5">Khung giờ</th>
                          <th className="px-5 py-3.5">Chủ đề</th>
                          <th className="px-5 py-3.5">Trạng thái</th>
                          <th className="px-5 py-3.5 text-right">Điểm danh</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/5 dark:divide-white/10">
                        {detail.sessions.map((s) => {
                          const badge =
                            SESSION_STATUS_BADGE[s.status] ||
                            SESSION_STATUS_BADGE.SCHEDULED;
                          return (
                            <tr
                              key={s.id}
                              className="hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
                            >
                              <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-semibold">
                                {formatVnDate(s.date)}
                              </td>
                              <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs">
                                {s.startTime} – {s.endTime}
                              </td>
                              <td className="px-5 py-3.5 font-semibold text-[#0B0D12] dark:text-white">
                                {s.topic || 'Sinh hoạt định kỳ'}
                              </td>
                              <td className="whitespace-nowrap px-5 py-3.5">
                                <span
                                  className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.cls}`}
                                >
                                  {badge.label}
                                </span>
                              </td>
                              <td className="whitespace-nowrap px-5 py-3.5 text-right font-mono text-xs tabular-nums">
                                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                  {s.presentCount}
                                </span>
                                <span className="text-black/40 dark:text-white/40">
                                  /{s.totalMarked}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Tab 4: Điểm danh */}
              {activeTab === 'attendance' && (
                <div className="overflow-hidden rounded-2xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#161B22]">
                  {detail.attendanceRecords.length === 0 ? (
                    <div className="p-10 text-center text-sm text-black/55 dark:text-white/55">
                      Chưa có dữ liệu điểm danh.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-black/10 bg-[#FAF9F7] text-xs font-bold uppercase tracking-wider text-black/65 dark:border-white/10 dark:bg-[#0E1117] dark:text-white/65">
                            <th className="px-5 py-3.5">Ngày</th>
                            <th className="px-5 py-3.5">MSHS</th>
                            <th className="px-5 py-3.5">Học sinh</th>
                            <th className="px-5 py-3.5">Lớp</th>
                            <th className="px-5 py-3.5">Trạng thái</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/5 dark:divide-white/10">
                          {detail.attendanceRecords.slice(0, 80).map((r, i) => {
                            const badge =
                              ATTENDANCE_BADGE[r.status] ||
                              ATTENDANCE_BADGE.PRESENT;
                            return (
                              <tr key={`${r.sessionId}-${r.studentId}-${i}`}>
                                <td className="whitespace-nowrap px-5 py-3 font-mono text-xs">
                                  {formatVnDate(r.date)}
                                </td>
                                <td className="whitespace-nowrap px-5 py-3 font-mono text-xs font-bold text-[#F37021]">
                                  {r.mshs}
                                </td>
                                <td className="whitespace-nowrap px-5 py-3 font-semibold text-[#0B0D12] dark:text-white">
                                  {r.fullName}
                                </td>
                                <td className="whitespace-nowrap px-5 py-3 text-xs">
                                  {r.className}
                                </td>
                                <td className="whitespace-nowrap px-5 py-3">
                                  <span
                                    className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.cls}`}
                                  >
                                    {badge.label}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Tab 5: Nhận xét */}
              {activeTab === 'evaluations' && (
                <div className="space-y-3">
                  {evaluations.length === 0 ? (
                    <div className="rounded-2xl border border-black/10 bg-white p-10 text-center text-sm text-black/55 dark:border-white/10 dark:bg-[#161B22] dark:text-white/55">
                      Chưa có nhận xét nào từ giáo viên CLB.
                    </div>
                  ) : (
                    evaluations.map((ev, idx) => (
                      <div
                        key={`${ev.sessionId}-${ev.studentId}-${idx}`}
                        className="rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-[#161B22]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-sm font-bold text-[#0B0D12] dark:text-white">
                            {ev.fullName}{' '}
                            <span className="font-mono text-xs font-semibold text-[#F37021]">
                              ({ev.mshs} • {ev.className})
                            </span>
                          </div>
                          <span className="font-mono text-xs text-black/50 dark:text-white/50">
                            {formatVnDate(ev.date)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm text-black/75 dark:text-white/75">
                          {ev.teacherNote}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* Tab 6: Thống kê */}
              {activeTab === 'stats' && (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    {
                      label: 'Có mặt đúng giờ',
                      value: detail.stats.presentCount,
                      cls: 'text-emerald-600 dark:text-emerald-400',
                    },
                    {
                      label: 'Đi muộn',
                      value: detail.stats.lateCount,
                      cls: 'text-amber-600 dark:text-amber-400',
                    },
                    {
                      label: 'Vắng có phép',
                      value: detail.stats.absentExcusedCount,
                      cls: 'text-sky-600 dark:text-sky-400',
                    },
                    {
                      label: 'Vắng không phép',
                      value: detail.stats.absentUnexcusedCount,
                      cls: 'text-red-600 dark:text-red-400',
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-[#161B22]"
                    >
                      <div className="text-xs font-semibold text-black/55 dark:text-white/55">
                        {item.label}
                      </div>
                      <div
                        className={`mt-2 font-display text-3xl font-extrabold tabular-nums ${item.cls}`}
                      >
                        {item.value}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Tab 7: Hình ảnh hoạt động */}
              {activeTab === 'media' && (
                <div>
                  {detail.mediaPosts.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-2xl border border-black/10 bg-white py-16 text-center dark:border-white/10 dark:bg-[#161B22]">
                      <ImageIcon className="h-9 w-9 text-black/20 dark:text-white/20" />
                      <p className="mt-3 text-sm text-black/55 dark:text-white/55">
                        Chưa có hình ảnh hoặc bài truyền thông hoạt động cho CLB này.
                      </p>
                    </div>
                  ) : (
                    <div className="grid gap-4 md:grid-cols-2">
                      {detail.mediaPosts.map((post) => (
                        <article
                          key={post.id}
                          className="rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-[#161B22]"
                        >
                          <div className="flex items-center justify-between text-xs text-black/50 dark:text-white/50">
                            <span>{post.authorName}</span>
                            <span>
                              {new Date(post.createdAt).toLocaleDateString('vi-VN')}
                            </span>
                          </div>
                          <h3 className="mt-2 font-display text-base font-bold text-[#0B0D12] dark:text-white">
                            {post.title}
                          </h3>
                          <p className="mt-1.5 text-sm leading-relaxed text-black/70 dark:text-white/70">
                            {post.content}
                          </p>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Tab 8: Báo cáo */}
              {activeTab === 'report' && (
                <div className="rounded-2xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-[#161B22]">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="font-display text-lg font-bold text-[#0B0D12] dark:text-white">
                        Báo cáo tổng hợp {detail.club.name}
                      </h2>
                      <p className="mt-1 text-sm text-black/60 dark:text-white/60">
                        {detail.stats.totalStudents} học sinh •{' '}
                        {detail.stats.totalSessions} buổi học • Tỷ lệ chuyên cần{' '}
                        {detail.stats.attendanceRate}%
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={exportCsvReport}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#F37021] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#d95f18]"
                    >
                      <Download className="h-4 w-4" />
                      <span>Xuất danh sách CSV</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </DashboardShell>
  );
}

