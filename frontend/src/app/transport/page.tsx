'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AdminTransportStudentRow,
  AuthUser,
  TransportHandoverStatus,
  TransportRouteItem,
  UserRole,
} from '@scms/shared';
import {
  AlertTriangle,
  ArrowUpRight,
  Bus,
  CheckCircle2,
  Clock,
  LayoutGrid,
  LayoutList,
  Phone,
  RotateCcw,
  Search,
  Send,
  Settings2,
  UserCheck,
  Users,
} from 'lucide-react';
import AppDatePicker from '@/components/AppDatePicker';
import AppSelect from '@/components/AppSelect';
import DashboardShell from '@/components/DashboardShell';
import ExpandableSearch from '@/components/ExpandableSearch';
import { fetchWithAuth } from '@/lib/api';
import { useNotify } from '@/lib/useNotify';

function getTodayVnDate(): string {
  return new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
}

const HANDOVER_BADGE: Record<
  TransportHandoverStatus,
  { label: string; cls: string }
> = {
  PENDING: {
    label: 'Chưa bàn giao',
    cls: 'bg-neutral-500/12 text-neutral-700 dark:bg-white/10 dark:text-white/75',
  },
  HANDED_OVER: {
    label: 'Đã bàn giao',
    cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
  },
  NEEDS_VERIFICATION: {
    label: 'Cần xác minh',
    cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  },
  ALERT: {
    label: 'Cảnh báo',
    cls: 'bg-red-500/15 text-red-600 dark:text-red-400',
  },
};

function TransportContent({ user }: { user: AuthUser }) {
  const isAdmin =
    user.role === UserRole.CLUB_ADMIN || user.role === UserRole.SUPER_ADMIN;

  // Admin can toggle between Admin Overview (default) and Route Directory view
  const [adminViewMode, setAdminViewMode] = useState<'overview' | 'routes'>(
    'overview',
  );
  const [date, setDate] = useState<string>(() => getTodayVnDate());

  // Teacher / Route Directory state
  const [routes, setRoutes] = useState<TransportRouteItem[]>([]);
  const [clubs, setClubs] = useState<{ id: string; code: string; name: string }[]>([]);
  const [loadingRoutes, setLoadingRoutes] = useState(true);
  const [filterRouteId, setFilterRouteId] = useState('');
  const [filterClubName, setFilterClubName] = useState('');
  const [search, setSearch] = useState('');
  const [layoutMode, setLayoutMode] = useState<'list' | 'grid'>('grid');

  // Admin Overview state
  const [overviewLoading, setOverviewLoading] = useState(isAdmin);
  const [overviewSummary, setOverviewSummary] = useState({
    totalStudents: 0,
    notifiedCount: 0,
    unnotifiedCount: 0,
    attentionCount: 0,
  });
  const [overviewRoutes, setOverviewRoutes] = useState<
    { id: string; code: string; name: string }[]
  >([]);
  const [overviewRows, setOverviewRows] = useState<AdminTransportStudentRow[]>([]);
  const [adminSearch, setAdminSearch] = useState('');
  const [adminRouteFilter, setAdminRouteFilter] = useState('');
  const [notifyingId, setNotifyingId] = useState<string | null>(null);
  const [notifyingBulk, setNotifyingBulk] = useState(false);

  const [notifyApi, contextHolder] = useNotify();

  const loadRoutes = useCallback(async () => {
    setLoadingRoutes(true);
    try {
      const res = await fetchWithAuth(
        `/notifications/transport/routes?date=${date}`,
      );
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message || 'Không thể tải danh sách tuyến xe.');
      }
      const data = (await res.json()) as {
        date: string;
        clubs: { id: string; code: string; name: string }[];
        routes: TransportRouteItem[];
      };
      setRoutes(data.routes || []);
      setClubs(data.clubs || []);
    } catch (err) {
      notifyApi.error({
        title: 'Lỗi tải tuyến xe',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setLoadingRoutes(false);
    }
  }, [date, notifyApi]);

  const loadAdminOverview = useCallback(async () => {
    if (!isAdmin) return;
    setOverviewLoading(true);
    try {
      const res = await fetchWithAuth(
        `/notifications/transport/admin-overview?date=${date}`,
      );
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(
          err.message || 'Không thể tải bảng theo dõi xe tuyến.',
        );
      }
      const data = (await res.json()) as {
        summary: {
          totalStudents: number;
          notifiedCount: number;
          unnotifiedCount: number;
          attentionCount: number;
        };
        routes: { id: string; code: string; name: string }[];
        rows: AdminTransportStudentRow[];
      };
      setOverviewSummary(data.summary);
      setOverviewRoutes(data.routes || []);
      setOverviewRows(data.rows || []);
    } catch (err) {
      notifyApi.error({
        title: 'Lỗi tải dữ liệu',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setOverviewLoading(false);
    }
  }, [isAdmin, date, notifyApi]);

  useEffect(() => {
    loadRoutes();
  }, [loadRoutes]);

  useEffect(() => {
    if (isAdmin) {
      loadAdminOverview();
    }
  }, [isAdmin, loadAdminOverview]);

  const filteredRoutes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return routes.filter((r) => {
      if (filterRouteId && r.id !== filterRouteId) return false;
      if (filterClubName && !r.clubNames.includes(filterClubName)) return false;
      if (!q) return true;
      return (
        r.code.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        (r.driverName || '').toLowerCase().includes(q) ||
        (r.monitorName || '').toLowerCase().includes(q) ||
        r.students.some(
          (s) =>
            s.fullName.toLowerCase().includes(q) ||
            s.mshs.toLowerCase().includes(q),
        )
      );
    });
  }, [routes, filterRouteId, filterClubName, search]);

  const filteredOverviewRows = useMemo(() => {
    const q = adminSearch.trim().toLowerCase();
    return overviewRows.filter((row) => {
      if (adminRouteFilter && row.routeId !== adminRouteFilter) return false;
      if (!q) return true;
      return (
        row.fullName.toLowerCase().includes(q) ||
        row.mshs.toLowerCase().includes(q) ||
        row.className.toLowerCase().includes(q) ||
        row.routeCode.toLowerCase().includes(q) ||
        row.clubs.some((c) => c.clubName.toLowerCase().includes(q))
      );
    });
  }, [overviewRows, adminSearch, adminRouteFilter]);

  const handleNotifyTeachers = async (studentIds?: string[]) => {
    const isBulk = !studentIds || studentIds.length === 0;
    if (isBulk) setNotifyingBulk(true);
    else setNotifyingId(studentIds[0]);

    try {
      const targetIds = isBulk
        ? overviewRows.filter((r) => !r.notifiedTeacher).map((r) => r.studentId)
        : studentIds;

      if (targetIds.length === 0) {
        notifyApi.info({
          title: 'Đã báo toàn bộ giáo viên',
          description: 'Tất cả học sinh xe tuyến hôm nay đã được nhắc cho ra về.',
          placement: 'topRight',
        });
        return;
      }

      const res = await fetchWithAuth('/notifications/transport/notify-teachers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, studentIds: targetIds }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message || 'Gửi thông báo thất bại.');
      }
      const data = (await res.json()) as {
        notifiedStudents: number;
        notifiedTeachers: number;
      };
      notifyApi.success({
        title: 'Đã báo giáo viên cho học sinh ra về',
        description: `Đã gửi nhắc nhở tới ${data.notifiedTeachers} giáo viên phụ trách (${data.notifiedStudents} học sinh).`,
        placement: 'topRight',
      });
      await loadAdminOverview();
    } catch (err) {
      notifyApi.error({
        title: 'Thao tác thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setNotifyingBulk(false);
      setNotifyingId(null);
    }
  };

  // =========================================================================
  // ADMIN CLB VIEW (Image 4 renovated)
  // =========================================================================
  if (isAdmin && adminViewMode === 'overview') {
    return (
      <div className="mx-auto max-w-6xl space-y-6 pt-2">
        {contextHolder}

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#0B0D12] dark:text-white sm:text-3xl">
              Theo Dõi Học Sinh Xe Tuyến
            </h1>
            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-full border border-black/10 bg-white px-3 py-1 font-semibold text-[#0B0D12] dark:border-white/10 dark:bg-[#161B22] dark:text-white">
                Tổng: <strong className="tabular-nums">{overviewSummary.totalStudents}</strong> HS xe tuyến
              </span>
              <span className="rounded-full bg-emerald-500/12 px-3 py-1 font-semibold text-emerald-700 dark:text-emerald-400">
                Đã báo GV: <strong className="tabular-nums">{overviewSummary.notifiedCount}</strong>
              </span>
              <span className="rounded-full bg-amber-500/12 px-3 py-1 font-semibold text-amber-700 dark:text-amber-400">
                Chưa báo: <strong className="tabular-nums">{overviewSummary.unnotifiedCount}</strong>
              </span>
              {overviewSummary.attentionCount > 0 && (
                <span className="rounded-full bg-red-500/12 px-3 py-1 font-semibold text-red-600 dark:text-red-400">
                  {overviewSummary.attentionCount} HS cần lưu ý giờ kết thúc CLB sau giờ xe chạy
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={notifyingBulk || overviewSummary.unnotifiedCount === 0}
              onClick={() => handleNotifyTeachers()}
              className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full bg-[#F37021] px-4 text-xs font-bold text-white transition hover:bg-[#d95f18] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              <span>
                {notifyingBulk
                  ? 'Đang gửi...'
                  : `Báo GV cho ra về (${overviewSummary.unnotifiedCount} HS chưa báo)`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setAdminViewMode('routes')}
              className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-black/15 bg-white px-4 text-xs font-semibold text-[#0B0D12] transition hover:border-[#F37021] hover:text-[#F37021] dark:border-white/15 dark:bg-[#161B22] dark:text-white"
            >
              <Settings2 className="h-3.5 w-3.5" />
              <span>Quản lý xe tuyến</span>
            </button>
          </div>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-[#161B22]">
          <div className="flex flex-wrap items-center gap-2.5">
            <AppDatePicker
              variant="pill"
              size="sm"
              value={date}
              onChange={(val) => {
                if (val) setDate(val);
              }}
            />
            <AppSelect
              variant="pill"
              size="sm"
              value={adminRouteFilter}
              onChange={setAdminRouteFilter}
              options={[
                { value: '', label: 'Tất cả tuyến xe' },
                ...overviewRoutes.map((r) => ({
                  value: r.id,
                  label: `${r.code} • ${r.name}`,
                })),
              ]}
              className="min-w-[190px]"
            />
          </div>

          <ExpandableSearch
            value={adminSearch}
            onChange={setAdminSearch}
            placeholder="Tìm theo tên, MSHS, lớp, CLB..."
          />
        </div>

        {/* Table */}
        {overviewLoading ? (
          <div className="overflow-hidden rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-[#161B22]">
            <div className="animate-pulse space-y-3.5">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-14 rounded-xl bg-black/[0.06] dark:bg-white/[0.06]"
                />
              ))}
            </div>
          </div>
        ) : filteredOverviewRows.length === 0 ? (
          <div className="rounded-2xl border border-black/10 bg-white p-12 text-center text-sm text-black/55 dark:border-white/10 dark:bg-[#161B22] dark:text-white/55">
            Không có học sinh đăng ký xe tuyến phù hợp.
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#161B22]">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-black/10 bg-[#FAF9F7] text-xs font-bold uppercase tracking-wider text-black/65 dark:border-white/10 dark:bg-[#0E1117] dark:text-white/65">
                    <th className="px-4 py-3.5">Học sinh / Lớp</th>
                    <th className="px-4 py-3.5">CLB tham gia &amp; Giờ tan</th>
                    <th className="px-4 py-3.5">Tuyến xe &amp; Giờ chạy</th>
                    <th className="px-4 py-3.5">Trạng thái ra về</th>
                    <th className="px-4 py-3.5">Thông báo thầy cô</th>
                    <th className="px-4 py-3.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5 dark:divide-white/10">
                  {filteredOverviewRows.map((row) => {
                    const statusBadge = HANDOVER_BADGE[row.handoverStatus];
                    const busy = notifyingId === row.studentId;
                    return (
                      <tr
                        key={row.studentId}
                        className="hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
                      >
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <div className="font-bold text-[#F37021]">
                            {row.fullName}
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] text-black/55 dark:text-white/55">
                            {row.mshs} • Lớp {row.className}
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          {row.clubs.length === 0 ? (
                            <span className="text-xs text-black/45 dark:text-white/45">
                              Chưa ghi danh CLB
                            </span>
                          ) : (
                            <div className="space-y-1.5">
                              {row.clubs.map((c) => (
                                <div key={c.clubId} className="text-xs">
                                  <div className="font-semibold text-[#0B0D12] dark:text-white">
                                    {c.clubName}{' '}
                                    <span className="font-normal text-black/55 dark:text-white/55">
                                      (Tan {c.endTime}
                                      {c.teacherName ? ` • ${c.teacherName}` : ''})
                                    </span>
                                  </div>
                                  {c.afterBusDeparture ? (
                                    <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 dark:text-red-400">
                                      <AlertTriangle className="h-3 w-3" />
                                      <span>Tan sau giờ xe chạy (16:50)</span>
                                    </div>
                                  ) : (
                                    <div className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                                      100% về xe tuyến ({row.departureTime})
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5 text-xs">
                          <div className="font-bold text-[#0B0D12] dark:text-white">
                            {row.routeCode} • Tập trung {row.gatherTime} • Ra về{' '}
                            {row.departureTime}
                          </div>
                          <div className="mt-0.5 text-[11px] text-black/55 dark:text-white/55">
                            {row.routeName}
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5">
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadge.cls}`}
                          >
                            {statusBadge.label}
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5">
                          {row.notifiedTeacher ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Đã báo GV</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#F37021]">
                              <Clock className="h-3.5 w-3.5" />
                              <span>Chưa báo GV</span>
                            </span>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5 text-right">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handleNotifyTeachers([row.studentId])
                            }
                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition disabled:opacity-50 ${
                              row.notifiedTeacher
                                ? 'border border-black/15 bg-[#FAF9F7] text-[#0B0D12] hover:border-[#F37021] hover:text-[#F37021] dark:border-white/15 dark:bg-[#0E1117] dark:text-white'
                                : 'bg-orange-50 text-[#F37021] hover:bg-[#F37021] hover:text-white dark:bg-[#F37021]/15 dark:hover:bg-[#F37021]'
                            }`}
                          >
                            <Send className="h-3 w-3" />
                            <span>
                              {busy
                                ? 'Đang gửi...'
                                : row.notifiedTeacher
                                  ? 'Nhắc lại GV'
                                  : 'Báo GV cho ra về'}
                            </span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // TEACHER / STAFF VIEW (Left Filter + Right List/Grid -> Route Detail)
  // =========================================================================
  return (
    <div className="mx-auto max-w-6xl space-y-6 pt-2">
      {contextHolder}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0B0D12] dark:text-white sm:text-4xl">
          Xe Tuyến
        </h1>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setAdminViewMode('overview')}
            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-black/15 bg-white px-4 text-xs font-semibold text-[#0B0D12] transition hover:border-[#F37021] hover:text-[#F37021] dark:border-white/15 dark:bg-[#161B22] dark:text-white"
          >
            <Users className="h-3.5 w-3.5" />
            <span>Theo dõi học sinh xe tuyến</span>
          </button>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Filter Sidebar */}
        <aside className="lg:col-span-4 xl:col-span-3">
          <div className="sticky top-6 space-y-4 rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-[#161B22]">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold uppercase tracking-wider text-[#0B0D12] dark:text-white">
                Bộ lọc tìm kiếm
              </h2>
              {(filterRouteId || filterClubName || search) && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterRouteId('');
                    setFilterClubName('');
                    setSearch('');
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#F37021] hover:underline"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Đặt lại</span>
                </button>
              )}
            </div>

            {/* Integrated Search */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-black/60 dark:text-white/60">
                Tìm kiếm nhanh
              </label>
              <div className="flex items-center gap-2 rounded-xl border border-black/15 bg-[#FAF9F7] px-3 py-2 dark:border-white/15 dark:bg-[#0E1117]">
                <Search className="h-4 w-4 shrink-0 text-[#F37021]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tên tuyến, học sinh, tài xế..."
                  className="w-full bg-transparent text-xs font-medium text-[#0B0D12] outline-none placeholder:text-black/45 dark:text-white dark:placeholder:text-white/45"
                />
              </div>
            </div>

            {/* Date Filter */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-black/60 dark:text-white/60">
                Ngày vận hành
              </label>
              <AppDatePicker
                value={date}
                onChange={(val) => {
                  if (val) setDate(val);
                }}
                className="w-full"
              />
            </div>

            {/* Route Filter */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-black/60 dark:text-white/60">
                Tên chuyến xe
              </label>
              <AppSelect
                value={filterRouteId}
                onChange={setFilterRouteId}
                showSearch
                popupMatchSelectWidth
                className="w-full"
                options={[
                  { value: '', label: 'Tất cả chuyến xe' },
                  ...routes.map((r) => ({
                    value: r.id,
                    label: `${r.code} • ${r.name}`,
                  })),
                ]}
              />
            </div>

            {/* Club Filter */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-black/60 dark:text-white/60">
                Câu lạc bộ
              </label>
              <AppSelect
                value={filterClubName}
                onChange={setFilterClubName}
                showSearch
                popupMatchSelectWidth
                className="w-full"
                options={[
                  { value: '', label: 'Tất cả câu lạc bộ' },
                  ...clubs.map((c) => ({
                    value: c.name,
                    label: `${c.code} • ${c.name}`,
                  })),
                ]}
              />
            </div>
          </div>
        </aside>

        {/* Right List / Grid Area */}
        <section className="space-y-4 lg:col-span-8 xl:col-span-9">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/10 bg-white px-5 py-3.5 dark:border-white/10 dark:bg-[#161B22]">
            <div className="text-xs font-semibold text-black/65 dark:text-white/65">
              Hiển thị <strong className="text-[#0B0D12] dark:text-white">{filteredRoutes.length}</strong> chuyến xe
            </div>

            <div className="inline-flex items-center rounded-xl border border-black/10 bg-[#FAF9F7] p-1 dark:border-white/10 dark:bg-[#0E1117]">
              <button
                type="button"
                onClick={() => setLayoutMode('grid')}
                aria-label="Hiển thị dạng lưới"
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  layoutMode === 'grid'
                    ? 'bg-white text-[#F37021] shadow-2xs dark:bg-[#161B22]'
                    : 'text-black/55 hover:text-[#0B0D12] dark:text-white/55 dark:hover:text-white'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>Lưới</span>
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode('list')}
                aria-label="Hiển thị dạng danh sách"
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  layoutMode === 'list'
                    ? 'bg-white text-[#F37021] shadow-2xs dark:bg-[#161B22]'
                    : 'text-black/55 hover:text-[#0B0D12] dark:text-white/55 dark:hover:text-white'
                }`}
              >
                <LayoutList className="h-3.5 w-3.5" />
                <span>Danh sách</span>
              </button>
            </div>
          </div>

          {loadingRoutes ? (
            <div
              className={
                layoutMode === 'grid'
                  ? 'grid gap-4 sm:grid-cols-2'
                  : 'space-y-3'
              }
            >
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-36 animate-pulse rounded-2xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#161B22]"
                />
              ))}
            </div>
          ) : filteredRoutes.length === 0 ? (
            <div className="rounded-2xl border border-black/10 bg-white p-12 text-center text-sm text-black/55 dark:border-white/10 dark:bg-[#161B22] dark:text-white/55">
              Không tìm thấy tuyến xe phù hợp với bộ lọc.
            </div>
          ) : (
            <div
              className={
                layoutMode === 'grid'
                  ? 'grid gap-4 sm:grid-cols-2'
                  : 'space-y-3'
              }
            >
              {filteredRoutes.map((route) => (
                <Link
                  key={route.id}
                  href={`/transport/${route.id}?date=${date}`}
                  className={`group flex rounded-2xl border border-black/10 bg-white p-5 transition hover:border-[#F37021] dark:border-white/10 dark:bg-[#161B22] dark:hover:border-[#F37021] ${
                    layoutMode === 'list'
                      ? 'flex-col justify-between gap-4 sm:flex-row sm:items-center'
                      : 'flex-col justify-between gap-4'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#F37021]/10 px-2.5 py-1 font-mono text-xs font-bold text-[#F37021]">
                        <Bus className="h-3.5 w-3.5" />
                        {route.code}
                      </span>
                      <span className="rounded-full bg-black/[0.05] px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-[#0B0D12] dark:bg-white/10 dark:text-white">
                        {route.studentCount} HS
                      </span>
                    </div>

                    <h3 className="mt-3 font-display text-lg font-bold text-[#0B0D12] group-hover:text-[#F37021] dark:text-white">
                      {route.name}
                    </h3>

                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-black/60 dark:text-white/60">
                      {route.driverName && (
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="h-3.5 w-3.5 text-[#F37021]" />
                          {route.driverName}
                        </span>
                      )}
                      {route.driverPhone && (
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Phone className="h-3.5 w-3.5 text-[#F37021]" />
                          {route.driverPhone}
                        </span>
                      )}
                    </div>
                  </div>

                  <div
                    className={`flex items-center justify-between gap-2 border-t border-black/8 pt-3 dark:border-white/10 ${
                      layoutMode === 'list'
                        ? 'sm:border-t-0 sm:pt-0'
                        : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                      <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-emerald-700 dark:text-emerald-400">
                        {route.handoverCounts.handedOver} đã giao
                      </span>
                      {route.handoverCounts.needsVerification > 0 && (
                        <span className="rounded-full bg-amber-500/12 px-2 py-0.5 text-amber-700 dark:text-amber-400">
                          {route.handoverCounts.needsVerification} xác minh
                        </span>
                      )}
                      {route.handoverCounts.alert > 0 && (
                        <span className="rounded-full bg-red-500/12 px-2 py-0.5 text-red-600 dark:text-red-400">
                          {route.handoverCounts.alert} cảnh báo
                        </span>
                      )}
                    </div>

                    <ArrowUpRight className="h-4 w-4 shrink-0 text-black/35 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#F37021] dark:text-white/35" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default function TransportPage() {
  return (
    <DashboardShell hideHeader>
      {(user) => <TransportContent user={user} />}
    </DashboardShell>
  );
}
