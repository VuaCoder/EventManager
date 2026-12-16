'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AbsenceWarningRow,
  AbsenceWarningSeverity,
  UserRole,
} from '@scms/shared';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  MessageSquare,
  ShieldAlert,
  X,
} from 'lucide-react';
import AppSelect from '@/components/AppSelect';
import DashboardShell from '@/components/DashboardShell';
import ExpandableSearch from '@/components/ExpandableSearch';
import { fetchWithAuth } from '@/lib/api';
import { useNotify } from '@/lib/useNotify';

const SEVERITY_META: Record<
  AbsenceWarningSeverity,
  { label: string; badgeCls: string }
> = {
  CRITICAL: {
    label: 'Đề xuất can thiệp (≥ 4 buổi)',
    badgeCls:
      'bg-rose-500/12 text-rose-700 ring-1 ring-inset ring-rose-500/20 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30',
  },
  WARNING: {
    label: 'Cảnh báo tăng cường (≥ 3 buổi)',
    badgeCls:
      'bg-amber-500/12 text-amber-700 ring-1 ring-inset ring-amber-500/25 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30',
  },
  WATCH: {
    label: 'Theo dõi (≥ 2 buổi)',
    badgeCls:
      'bg-sky-500/12 text-sky-700 ring-1 ring-inset ring-sky-500/20 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30',
  },
};

const STATUS_META: Record<
  'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED',
  { label: string; cls: string }
> = {
  OPEN: {
    label: 'Chưa xử lý',
    cls: 'bg-neutral-500/10 text-neutral-700 dark:bg-white/10 dark:text-white/80',
  },
  ACKNOWLEDGED: {
    label: 'Đang theo dõi',
    cls: 'bg-amber-500/12 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  },
  RESOLVED: {
    label: 'Đã xử lý',
    cls: 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  },
};

export default function AbsenceAlertsPage() {
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<AbsenceWarningRow[]>([]);
  const [clubs, setClubs] = useState<{ id: string; code: string; name: string }[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    criticalCount: 0,
    warningCount: 0,
    openCount: 0,
  });
  const [pagination, setPagination] = useState({
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1,
  });

  // Filters
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [clubFilter, setClubFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  // Resolution modal
  const [activeRow, setActiveRow] = useState<AbsenceWarningRow | null>(null);
  const [modalStatus, setModalStatus] = useState<
    'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED'
  >('ACKNOWLEDGED');
  const [modalNote, setModalNote] = useState('');
  const [saving, setSaving] = useState(false);

  const [notifyApi, contextHolder] = useNotify();

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: '10',
      });
      if (severityFilter !== 'ALL') params.set('severity', severityFilter);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (clubFilter !== 'ALL') params.set('clubId', clubFilter);
      if (search.trim()) params.set('search', search.trim());

      const res = await fetchWithAuth(
        `/schedule/absence-alerts?${params.toString()}`,
      );
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(
          err.message || 'Không thể tải danh sách cảnh báo vắng học.',
        );
      }
      const data = (await res.json()) as {
        summary: typeof summary;
        clubs: typeof clubs;
        rows: AbsenceWarningRow[];
        pagination: typeof pagination;
      };
      setSummary(data.summary);
      setClubs(data.clubs || []);
      setRows(data.rows || []);
      setPagination(data.pagination);
    } catch (err) {
      notifyApi.error({
        title: 'Lỗi tải dữ liệu',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setLoading(false);
    }
  }, [page, severityFilter, statusFilter, clubFilter, search, notifyApi]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openResolveModal = (row: AbsenceWarningRow) => {
    setActiveRow(row);
    setModalStatus(row.status === 'OPEN' ? 'ACKNOWLEDGED' : row.status);
    setModalNote(row.resolvedNote || '');
  };

  const handleSaveResolution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRow) return;
    setSaving(true);
    try {
      const res = await fetchWithAuth('/schedule/absence-alerts/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          alertId: activeRow.alertId,
          studentId: activeRow.studentId,
          clubId: activeRow.clubId,
          status: modalStatus,
          resolvedNote: modalNote.trim() || undefined,
          severity: activeRow.severity,
          consecutiveAbsences: activeRow.consecutiveAbsences,
          totalUnexcused: activeRow.unexcusedCount,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message || 'Không thể cập nhật trạng thái.');
      }
      notifyApi.success({
        title: 'Đã cập nhật xử lý',
        description: `${activeRow.fullName} • ${STATUS_META[modalStatus].label}`,
        placement: 'topRight',
      });
      setActiveRow(null);
      await loadData();
    } catch (err) {
      notifyApi.error({
        title: 'Cập nhật thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardShell hideHeader>
      {(user) => {
        const canAccess =
          user.role === UserRole.SUPER_ADMIN ||
          user.role === UserRole.CLUB_ADMIN ||
          user.role === UserRole.HOMEROOM_TEACHER;
        if (!canAccess) {
          return (
            <div className="mx-auto max-w-2xl rounded-2xl border border-black/10 bg-white p-10 text-center text-sm text-black/60 dark:border-white/10 dark:bg-[#161B22] dark:text-white/60">
              Bạn không có quyền truy cập trang Theo dõi vắng học &amp; Cảnh báo sớm.
            </div>
          );
        }
        return (
          <div className="mx-auto max-w-6xl space-y-6 pt-2">
        {contextHolder}

        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0B0D12] dark:text-white sm:text-4xl">
              Theo Dõi Vắng Học &amp; Cảnh Báo Sớm
            </h1>
            <p className="mt-2 text-sm text-black/60 dark:text-white/60">
              Tính toán tự động trên các buổi hợp lệ đã chốt điểm danh (không
              tính buổi hủy hay học sinh chưa điểm danh).
            </p>
          </div>

          <Link
            href="/parent-notifications"
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-[#F37021] px-5 text-xs font-bold text-white transition hover:bg-[#d95f18]"
          >
            <Bell className="h-4 w-4" />
            <span>Gửi thông báo phụ huynh</span>
          </Link>
        </div>

        {/* Quick Urgency Filter Tabs + Toolbar */}
        <div className="space-y-3 rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-[#161B22]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSeverityFilter('ALL');
                  setStatusFilter('ALL');
                  setPage(1);
                }}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  severityFilter === 'ALL' && statusFilter === 'ALL'
                    ? 'bg-[#0B0D12] text-white dark:bg-white dark:text-[#0B0D12]'
                    : 'bg-[#FAF9F7] text-black/65 hover:text-[#0B0D12] dark:bg-[#0E1117] dark:text-white/65 dark:hover:text-white'
                }`}
              >
                <span>Tất cả</span>
                <span className="font-mono text-[11px] opacity-75">
                  {summary.total}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSeverityFilter('CRITICAL');
                  setStatusFilter('ALL');
                  setPage(1);
                }}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  severityFilter === 'CRITICAL'
                    ? 'bg-rose-600 text-white'
                    : 'bg-rose-500/10 text-rose-700 hover:bg-rose-500/20 dark:text-rose-300'
                }`}
              >
                <span>Cần can thiệp</span>
                <span className="font-mono text-[11px] opacity-85">
                  {summary.criticalCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSeverityFilter('WARNING');
                  setStatusFilter('ALL');
                  setPage(1);
                }}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  severityFilter === 'WARNING'
                    ? 'bg-amber-500 text-white'
                    : 'bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300'
                }`}
              >
                <span>Cảnh báo</span>
                <span className="font-mono text-[11px] opacity-85">
                  {summary.warningCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSeverityFilter('ALL');
                  setStatusFilter('OPEN');
                  setPage(1);
                }}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  statusFilter === 'OPEN'
                    ? 'bg-[#F37021] text-white'
                    : 'bg-orange-500/10 text-[#F37021] hover:bg-orange-500/20'
                }`}
              >
                <span>Chưa xử lý</span>
                <span className="font-mono text-[11px] opacity-85">
                  {summary.openCount}
                </span>
              </button>
            </div>

            <ExpandableSearch
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Tìm tên HS, MSHS, lớp, CLB..."
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 border-t border-black/8 pt-3 dark:border-white/10">
            <AppSelect
              variant="pill"
              size="sm"
              value={severityFilter}
              onChange={(val) => {
                setSeverityFilter(val);
                setPage(1);
              }}
              options={[
                { value: 'ALL', label: 'Tất cả mức cảnh báo' },
                { value: 'CRITICAL', label: 'Đề xuất can thiệp (≥ 4 buổi)' },
                { value: 'WARNING', label: 'Cảnh báo tăng cường (≥ 3 buổi)' },
                { value: 'WATCH', label: 'Theo dõi (≥ 2 buổi)' },
              ]}
              className="min-w-[210px]"
            />

            <AppSelect
              variant="pill"
              size="sm"
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              options={[
                { value: 'ALL', label: 'Tất cả trạng thái xử lý' },
                { value: 'OPEN', label: 'Chưa xử lý' },
                { value: 'ACKNOWLEDGED', label: 'Đang theo dõi' },
                { value: 'RESOLVED', label: 'Đã xử lý' },
              ]}
              className="min-w-[190px]"
            />

            <AppSelect
              variant="pill"
              size="sm"
              value={clubFilter}
              onChange={(val) => {
                setClubFilter(val);
                setPage(1);
              }}
              options={[
                { value: 'ALL', label: 'Tất cả câu lạc bộ' },
                ...clubs.map((c) => ({ value: c.id, label: c.name })),
              ]}
              className="min-w-[200px]"
            />
          </div>
        </div>

        {/* Table */}
        {loading ? (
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
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-black/10 bg-white px-6 py-16 text-center dark:border-white/10 dark:bg-[#161B22]">
            <ShieldAlert className="h-10 w-10 text-black/25 dark:text-white/25" />
            <p className="mt-3 text-sm font-bold text-[#0B0D12] dark:text-white">
              Không có cảnh báo vắng học phù hợp
            </p>
            <p className="mt-1 text-xs text-black/55 dark:text-white/55">
              Tất cả học sinh đang đi học đều đặn hoặc không khớp bộ lọc hiện tại.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#161B22]">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-black/10 bg-[#FAF9F7] text-[11px] font-bold uppercase tracking-wider text-black/60 dark:border-white/10 dark:bg-[#0E1117] dark:text-white/60">
                    <th className="px-4 py-3.5">Học sinh</th>
                    <th className="px-3 py-3.5">Lớp</th>
                    <th className="px-4 py-3.5">Câu lạc bộ</th>
                    <th className="px-3 py-3.5 text-center">Buổi hợp lệ</th>
                    <th className="px-3 py-3.5 text-center">Có phép</th>
                    <th className="px-3 py-3.5 text-center">K.phép</th>
                    <th className="px-3 py-3.5 text-center">Liên tiếp</th>
                    <th className="px-4 py-3.5">Mức độ</th>
                    <th className="px-4 py-3.5">Trạng thái</th>
                    <th className="px-4 py-3.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5 dark:divide-white/10">
                  {rows.map((row) => {
                    const sev = SEVERITY_META[row.severity];
                    const st = STATUS_META[row.status];
                    const hasParent = Boolean(row.parentName || row.parentPhone);
                    return (
                      <tr
                        key={`${row.studentId}-${row.clubId}`}
                        className="transition hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
                      >
                        <td className="px-4 py-3.5">
                          <div className="font-bold text-[#0B0D12] dark:text-white">
                            {row.fullName}
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] text-black/55 dark:text-white/55">
                            {row.mshs}
                          </div>
                          {hasParent && (
                            <div className="mt-0.5 text-[11px] text-black/50 dark:text-white/50">
                              PH: {row.parentName || 'Phụ huynh'}
                              {row.parentPhone ? ` • ${row.parentPhone}` : ''}
                            </div>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-3 py-3.5 font-semibold text-[#0B0D12] dark:text-white">
                          {row.className}
                        </td>

                        <td className="max-w-[200px] px-4 py-3.5">
                          <div className="truncate font-semibold text-[#0B0D12] dark:text-white">
                            {row.clubName}
                          </div>
                          <div className="mt-0.5 font-mono text-[10px] text-black/45 dark:text-white/45">
                            {row.clubCode}
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-3 py-3.5 text-center font-mono font-semibold tabular-nums">
                          {row.validSessionsCount}
                        </td>

                        <td className="whitespace-nowrap px-3 py-3.5 text-center font-mono font-semibold tabular-nums text-black/75 dark:text-white/75">
                          {row.excusedCount}
                        </td>

                        <td
                          className={`whitespace-nowrap px-3 py-3.5 text-center font-mono font-bold tabular-nums ${
                            row.unexcusedCount > 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-black/45 dark:text-white/45'
                          }`}
                        >
                          {row.unexcusedCount}
                        </td>

                        <td className="whitespace-nowrap px-3 py-3.5 text-center">
                          <span
                            className={`font-mono text-xs font-bold tabular-nums ${
                              row.consecutiveAbsences >= 2
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-black/70 dark:text-white/70'
                            }`}
                          >
                            {row.consecutiveAbsences} buổi
                          </span>
                        </td>

                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ${sev.badgeCls}`}
                          >
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            <span>{sev.label}</span>
                          </span>
                        </td>

                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ${st.cls}`}
                          >
                            {row.status === 'RESOLVED' ? (
                              <CheckCircle2 className="h-3 w-3 shrink-0" />
                            ) : (
                              <Clock className="h-3 w-3 shrink-0" />
                            )}
                            <span>{st.label}</span>
                          </span>
                          {row.resolvedNote && (
                            <p className="mt-1 max-w-[160px] truncate text-[11px] text-black/50 dark:text-white/50">
                              {row.resolvedNote}
                            </p>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => openResolveModal(row)}
                            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-black/15 bg-[#FAF9F7] px-3 py-1.5 text-xs font-bold text-[#0B0D12] transition hover:border-[#F37021] hover:text-[#F37021] dark:border-white/15 dark:bg-[#0E1117] dark:text-white dark:hover:border-[#F37021] dark:hover:text-[#F37021]"
                          >
                            <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                            <span>Xử lý</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {pagination.totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/10 bg-[#FAF9F7] px-4 py-3 text-xs dark:border-white/10 dark:bg-[#0E1117]">
                <span className="text-black/60 dark:text-white/60">
                  Trang{' '}
                  <strong className="text-[#0B0D12] dark:text-white">
                    {pagination.page}
                  </strong>{' '}
                  / {pagination.totalPages} ({pagination.total} cảnh báo)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={pagination.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-black/10 bg-white text-[#0B0D12] transition hover:border-[#F37021] hover:text-[#F37021] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/15 dark:bg-[#161B22] dark:text-white"
                    aria-label="Trang trước"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  {Array.from({ length: pagination.totalPages }).map((_, idx) => {
                    const p = idx + 1;
                    const active = p === pagination.page;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPage(p)}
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
                    disabled={pagination.page >= pagination.totalPages}
                    onClick={() =>
                      setPage((p) => Math.min(pagination.totalPages, p + 1))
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

        {/* Modal Xử lý cảnh báo */}
        {activeRow && (
          <div
            onClick={() => setActiveRow(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md overflow-hidden rounded-3xl border border-black/10 bg-white text-[#0B0D12] shadow-2xl dark:border-white/10 dark:bg-[#161B22] dark:text-white"
            >
              <div className="flex items-center justify-between border-b border-black/10 px-6 py-4 dark:border-white/10">
                <h3 className="font-display text-lg font-bold">
                  Xử lý cảnh báo vắng học
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveRow(null)}
                  aria-label="Đóng"
                  className="cursor-pointer rounded-full bg-neutral-200 p-1.5 text-[#0B0D12] transition hover:bg-neutral-300 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSaveResolution} className="space-y-4 p-6">
                <div className="rounded-xl border border-black/10 bg-[#FAF9F7] p-3.5 text-xs dark:border-white/10 dark:bg-[#0E1117]">
                  <div className="font-bold text-[#0B0D12] dark:text-white">
                    {activeRow.fullName} ({activeRow.mshs} • {activeRow.className})
                  </div>
                  <div className="mt-1 text-black/65 dark:text-white/65">
                    {activeRow.clubName} • Vắng {activeRow.totalAbsences} buổi (
                    {activeRow.unexcusedCount} không phép)
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-black/60 dark:text-white/60">
                    Trạng thái xử lý
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['OPEN', 'ACKNOWLEDGED', 'RESOLVED'] as const).map(
                      (statusKey) => {
                        const selected = modalStatus === statusKey;
                        return (
                          <button
                            key={statusKey}
                            type="button"
                            onClick={() => setModalStatus(statusKey)}
                            className={`cursor-pointer rounded-xl border px-2.5 py-2 text-xs font-bold transition ${
                              selected
                                ? 'border-[#F37021] bg-[#F37021] text-white'
                                : 'border-black/15 bg-[#FAF9F7] text-[#0B0D12] hover:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117] dark:text-white'
                            }`}
                          >
                            {STATUS_META[statusKey].label}
                          </button>
                        );
                      },
                    )}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-black/60 dark:text-white/60">
                    Ghi chú xử lý / Liên hệ phụ huynh
                  </label>
                  <textarea
                    rows={3}
                    value={modalNote}
                    onChange={(e) => setModalNote(e.target.value)}
                    placeholder="Ví dụ: Đã gọi điện trao đổi với phụ huynh, học sinh xin nghỉ ốm..."
                    className="w-full rounded-xl border border-black/15 bg-[#FAF9F7] px-3.5 py-2 text-sm text-[#0B0D12] placeholder:text-black/40 outline-none focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117] dark:text-white dark:placeholder:text-white/35"
                  />
                </div>

                <div className="flex justify-end gap-2 border-t border-black/10 pt-4 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => setActiveRow(null)}
                    className="cursor-pointer rounded-xl border border-black/15 px-4 py-2 text-xs font-bold text-[#0B0D12] transition hover:bg-black/5 dark:border-white/15 dark:text-white dark:hover:bg-white/10"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#F37021] px-5 py-2 text-xs font-bold text-white transition hover:bg-[#d95f18] disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{saving ? 'Đang lưu...' : 'Lưu xử lý'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
          </div>
        );
      }}
    </DashboardShell>
  );
}
