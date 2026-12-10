'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ClubReportRow } from '@scms/shared';
import DashboardShell from '@/components/DashboardShell';
import ExpandableSearch from '@/components/ExpandableSearch';
import { fetchWithAuth } from '@/lib/api';
import { useNotify } from '@/lib/useNotify';

export default function ClubReportsPage() {
  const [rows, setRows] = useState<ClubReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [notifyApi, contextHolder] = useNotify();

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchWithAuth('/schedule/club-reports');
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message || 'Không thể tải báo cáo tổng hợp.');
      }
      const data = (await res.json()) as { rows: ClubReportRow[] };
      setRows(data.rows || []);
    } catch (err) {
      notifyApi.error({
        title: 'Lỗi tải báo cáo',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setLoading(false);
    }
  }, [notifyApi]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.code.toLowerCase().includes(q) || r.name.toLowerCase().includes(q),
    );
  }, [rows, search]);

  return (
    <DashboardShell hideHeader>
      {() => (
        <div className="mx-auto max-w-6xl space-y-6 pt-2">
          {contextHolder}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0B0D12] dark:text-white sm:text-4xl">
              Báo Cáo Tổng Hợp
            </h1>

            <ExpandableSearch
              value={search}
              onChange={setSearch}
              placeholder="Tìm mã hoặc tên CLB..."
            />
          </div>

          {loading ? (
            <div className="overflow-hidden rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-[#161B22]">
              <div className="animate-pulse space-y-3.5">
                <div className="grid grid-cols-6 gap-4 border-b border-black/10 pb-3 dark:border-white/10">
                  <div className="h-3.5 w-14 rounded bg-black/10 dark:bg-white/10" />
                  <div className="h-3.5 w-32 rounded bg-black/10 dark:bg-white/10" />
                  <div className="ml-auto h-3.5 w-20 rounded bg-black/10 dark:bg-white/10" />
                  <div className="ml-auto h-3.5 w-20 rounded bg-black/10 dark:bg-white/10" />
                  <div className="ml-auto h-3.5 w-20 rounded bg-black/10 dark:bg-white/10" />
                  <div className="ml-auto h-3.5 w-24 rounded bg-black/10 dark:bg-white/10" />
                </div>
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="grid grid-cols-6 items-center gap-4 py-2.5">
                    <div className="h-4 w-16 rounded bg-black/[0.07] dark:bg-white/[0.08]" />
                    <div className="h-4 w-44 rounded bg-black/[0.07] dark:bg-white/[0.08]" />
                    <div className="ml-auto h-4 w-10 rounded bg-black/[0.07] dark:bg-white/[0.08]" />
                    <div className="ml-auto h-4 w-10 rounded bg-black/[0.07] dark:bg-white/[0.08]" />
                    <div className="ml-auto h-4 w-10 rounded bg-black/[0.07] dark:bg-white/[0.08]" />
                    <div className="ml-auto h-6 w-14 rounded-full bg-black/[0.07] dark:bg-white/[0.08]" />
                  </div>
                ))}
              </div>
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl border border-black/10 bg-white p-10 text-center text-sm opacity-55 dark:border-white/10 dark:bg-[#161B22]">
              Không có dữ liệu báo cáo.
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#161B22]">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-black/10 bg-[#FAF9F7] text-xs font-bold uppercase tracking-wider text-black/65 dark:border-white/10 dark:bg-[#0E1117] dark:text-white/65">
                      <th className="px-5 py-3.5">Mã CLB</th>
                      <th className="px-5 py-3.5">Tên câu lạc bộ</th>
                      <th className="px-5 py-3.5 text-right">Số thành viên</th>
                      <th className="px-5 py-3.5 text-right">Số buổi học</th>
                      <th className="px-5 py-3.5 text-right">Khóa đã học</th>
                      <th className="px-5 py-3.5 text-right">
                        Tỷ lệ chuyên cần
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5 dark:divide-white/10">
                    {filtered.map((row) => (
                      <tr
                        key={row.clubId}
                        className="hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
                      >
                        <td className="whitespace-nowrap px-5 py-4 font-mono text-xs font-bold text-[#F37021]">
                          {row.code}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 font-semibold">
                          {row.name}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-right font-mono font-bold tabular-nums">
                          {row.memberCount}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-right font-mono font-bold tabular-nums">
                          {row.sessionCount}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-right font-mono font-bold tabular-nums">
                          {row.completedCount}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-right">
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums ${
                              row.attendanceRate >= 85
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : row.attendanceRate >= 65
                                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                  : 'bg-red-500/15 text-red-600 dark:text-red-400'
                            }`}
                          >
                            {row.attendanceRate}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </DashboardShell>
  );
}

