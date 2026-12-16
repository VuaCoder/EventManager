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
  ChevronLeft,
  ChevronRight,
  Clock,
  LayoutGrid,
  LayoutList,
  Phone,
  RotateCcw,
  Search,
  Send,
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

  const [date, setDate] = useState<string>(() => getTodayVnDate());

  // Teacher / Route Directory state
  const [routes, setRoutes] = useState<TransportRouteItem[]>([]);
  const [clubs, setClubs] = useState<{ id: string; code: string; name: string }[]>([]);
  const [loadingRoutes, setLoadingRoutes] = useState(!isAdmin);
  const [filterRouteId, setFilterRouteId] = useState('');
  const [filterClubName, setFilterClubName] = useState('');
  const [search, setSearch] = useState('');
  const [layoutMode, setLayoutMode] = useState<'list' | 'grid'>('grid');

  // Admin Overview state
  const [overviewLoading, setOverviewLoading] = useState(isAdmin);
  const [overviewUnnotifiedCount, setOverviewUnnotifiedCount] = useState(0);
  const [overviewRoutes, setOverviewRoutes] = useState<
    { id: string; code: string; name: string }[]
  >([]);
  const [overviewRows, setOverviewRows] = useState<AdminTransportStudentRow[]>([]);
  const [adminSearch, setAdminSearch] = useState('');
  const [adminRouteFilter, setAdminRouteFilter] = useState('');
  const [adminPage, setAdminPage] = useState(1);
  const [adminPagination, setAdminPagination] = useState({
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1,
  });
  const [notifyingId, setNotifyingId] = useState<string | null>(null);
  const [notifyingBulk, setNotifyingBulk] = useState(false);

  const [notifyApi, contextHolder] = useNotify();

  const loadRoutes = useCallback(async () => {
    if (isAdmin) return;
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
  }, [isAdmin, date, notifyApi]);

  const loadAdminOverview = useCallback(async () => {
    if (!isAdmin) return;
    setOverviewLoading(true);
    try {
      const params = new URLSearchParams({
        date,
        page: String(adminPage),
        pageSize: '10',
      });
      if (adminRouteFilter) params.set('routeId', adminRouteFilter);
      if (adminSearch.trim()) params.set('search', adminSearch.trim());

      const res = await fetchWithAuth(
        `/notifications/transport/admin-overview?${params.toString()}`,
      );
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(
          err.message || 'Không thể tải bảng theo dõi xe tuyến.',
        );
      }
      const data = (await res.json()) as {
        summary: {
          unnotifiedCount: number;
        };
        routes: { id: string; code: string; name: string }[];
        rows: AdminTransportStudentRow[];
        pagination?: {
          page: number;
          pageSize: number;
          total: number;
          totalPages: number;
        };
      };
      setOverviewUnnotifiedCount(data.summary?.unnotifiedCount ?? 0);
      setOverviewRoutes(data.routes || []);
      setOverviewRows(data.rows || []);
      if (data.pagination) {
        setAdminPagination(data.pagination);
      }
    } catch (err) {
      notifyApi.error({
        title: 'Lỗi tải dữ liệu',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setOverviewLoading(false);
    }
  }, [isAdmin, date, adminPage, adminRouteFilter, adminSearch, notifyApi]);

  useEffect(() => {
    if (isAdmin) {
      loadAdminOverview();
    } else {
      loadRoutes();
    }
  }, [isAdmin, loadAdminOverview, loadRoutes]);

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
      if (isBulk && overviewUnnotifiedCount === 0) {
        notifyApi.info({
          title: 'Đã báo toàn bộ giáo viên',
          description: 'Tất cả học sinh xe tuyến hôm nay đã được nhắc cho ra về.',
          placement: 'topRight',
        });
        return;
      }

      const targetIds = isBulk ? undefined : studentIds;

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
  // ADMIN CLB VIEW ONLY (No toggle button, no summary pill bar)
  // =========================================================================
  if (isAdmin) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 pt-2">
        {contextHolder}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0B0D12] dark:text-white sm:text-4xl">
            Quản Lý Xe Tuyến
          </h1>

          <button
            type="button"
            disabled={notifyingBulk || overviewUnnotifiedCount === 0}
            onClick={() => handleNotifyTeachers()}
            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full bg-[#F37021] px-4 text-xs font-bold text-white transition hover:bg-[#d95f18] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Send className="h-3.5 w-3.5" />
            <span>
              {notifyingBulk
                ? 'Đang gửi...'
                : `Báo GV cho ra về (${overviewUnnotifiedCount} HS chưa báo)`}
            </span>
          </button>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-[#161B22]">
          <div className="flex flex-wrap items-center gap-2.5">
            <AppDatePicker
              variant="pill"
              size="sm"
              value={date}
              onChange={(val) => {
                if (val) {
                  setDate(val);
                  setAdminPage(1);
                }
              }}
            />
            <AppSelect
              variant="pill"
              size="sm"
              value={adminRouteFilter}
              onChange={(val) => {
                setAdminRouteFilter(val);
                setAdminPage(1);
              }}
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
            onChange={(val) => {
              setAdminSearch(val);
              setAdminPage(1);
            }}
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
                    <th className="px-4 py-3.5">Tuyến xe &amp; Địa điểm</th>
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
                                      (Tan {c.endTime})
                                    </span>
                                  </div>
                                  {c.afterBusDeparture ? (
                                    <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 dark:text-red-400">
                                      <AlertTriangle className="h-3 w-3" />
                                      <span>Tan sau giờ xe chạy</span>
                                    </div>
                                  ) : (
                                    <div className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                                      Tan trước giờ xe chạy
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5 text-xs">
                          <div className="font-mono font-bold text-[#F37021]">
                            {row.routeCode}
                          </div>
                          <div className="mt-0.5 font-semibold text-[#0B0D12] dark:text-white">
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

            {adminPagination.totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/10 bg-[#FAF9F7] px-4 py-3 text-xs dark:border-white/10 dark:bg-[#0E1117]">
                <span className="text-black/60 dark:text-white/60">
                  Trang <strong className="text-[#0B0D12] dark:text-white">{adminPagination.page}</strong> /{' '}
                  {adminPagination.totalPages} ({adminPagination.total} học sinh)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={adminPagination.page <= 1}
                    onClick={() => setAdminPage((p) => Math.max(1, p - 1))}
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-black/10 bg-white text-[#0B0D12] transition hover:border-[#F37021] hover:text-[#F37021] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/15 dark:bg-[#161B22] dark:text-white"
                    aria-label="Trang trước"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  {Array.from({ length: adminPagination.totalPages }).map((_, idx) => {
                    const p = idx + 1;
                    if (
                      adminPagination.totalPages > 7 &&
                      p !== 1 &&
                      p !== adminPagination.totalPages &&
                      Math.abs(p - adminPagination.page) > 1
                    ) {
                      if (
                        p === adminPagination.page - 2 ||
                        p === adminPagination.page + 2
                      ) {
                        return (
                          <span
                            key={p}
                            className="px-1 text-black/40 dark:text-white/40"
                          >
                            ...
                          </span>
                        );
                      }
                      return null;
                    }
                    const active = p === adminPagination.page;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setAdminPage(p)}
                        className={`inline-flex h-8 min-w-8 cursor-pointer items-center justify-center rounded-lg px-2 text-xs font-bold transition ${
                          active
                            ? 'bg-[#F37021] text-white'
                            : 'border border-black/10 bg-white text-[#0B0D12] hover:border-[#F37021] hover:text-[#F37021] dark:border-white/15 dark:bg-[#161B22] dark:text-white'
                        }`}
                      >
                        {p}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    disabled={adminPagination.page >= adminPagination.totalPages}
                    onClick={() =>
                      setAdminPage((p) =>
                        Math.min(adminPagination.totalPages, p + 1),
                      )
                    }
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-black/10 bg-white text-[#0B0D12] transition hover:border-[#F37021] hover:text-[#F37021] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/15 dark:bg-[#161B22] dark:text-white"
                    aria-label="Trang sau"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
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

        <div className="inline-flex items-center rounded-xl border border-black/10 bg-white p-1 dark:border-white/10 dark:bg-[#161B22]">
          <button
            type="button"
            onClick={() => setLayoutMode('grid')}
            title="Hiển thị dạng lưới"
            aria-label="Hiển thị dạng lưới"
            className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition ${
              layoutMode === 'grid'
                ? 'bg-[#FAF9F7] text-[#F37021] shadow-2xs dark:bg-[#0E1117]'
                : 'text-black/55 hover:text-[#0B0D12] dark:text-white/55 dark:hover:text-white'
            }`}
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setLayoutMode('list')}
            title="Hiển thị dạng danh sách"
            aria-label="Hiển thị dạng danh sách"
            className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition ${
              layoutMode === 'list'
                ? 'bg-[#FAF9F7] text-[#F37021] shadow-2xs dark:bg-[#0E1117]'
                : 'text-black/55 hover:text-[#0B0D12] dark:text-white/55 dark:hover:text-white'
            }`}
          >
            <LayoutList className="h-4 w-4" />
          </button>
        </div>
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
        <section className="lg:col-span-8 xl:col-span-9">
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
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#F37021]/10 px-2.5 py-1 font-mono text-xs font-bold text-[#F37021]">
                      <Bus className="h-3.5 w-3.5" />
                      {route.code}
                    </span>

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
                    className={`flex items-center justify-between gap-3 border-t border-black/8 pt-3 dark:border-white/10 ${
                      layoutMode === 'list' ? 'sm:border-t-0 sm:pt-0' : ''
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-black/[0.05] px-3 py-1 font-mono text-xs font-bold tabular-nums text-[#0B0D12] dark:bg-white/10 dark:text-white">
                      <Users className="h-3.5 w-3.5 text-[#F37021]" />
                      {route.studentCount} học sinh
                    </span>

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
