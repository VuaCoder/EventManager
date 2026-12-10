'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ClubListItem } from '@scms/shared';
import { ArrowUpRight, CalendarClock, MapPin, Users } from 'lucide-react';
import AppSelect from '@/components/AppSelect';
import DashboardShell from '@/components/DashboardShell';
import ExpandableSearch from '@/components/ExpandableSearch';
import { fetchWithAuth } from '@/lib/api';
import { useNotify } from '@/lib/useNotify';

export default function ClubsDirectoryPage() {
  const [clubs, setClubs] = useState<ClubListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [notifyApi, contextHolder] = useNotify();

  const loadClubs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchWithAuth('/schedule/clubs/directory');
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message || 'Không thể tải danh sách câu lạc bộ.');
      }
      const data = (await res.json()) as { clubs: ClubListItem[] };
      setClubs(data.clubs || []);
    } catch (err) {
      notifyApi.error({
        title: 'Lỗi tải dữ liệu',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setLoading(false);
    }
  }, [notifyApi]);

  useEffect(() => {
    loadClubs();
  }, [loadClubs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clubs.filter((c) => {
      if (statusFilter === 'ACTIVE' && !c.isActive) return false;
      if (statusFilter === 'INACTIVE' && c.isActive) return false;
      if (!q) return true;
      return (
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        (c.leadTeacherName || '').toLowerCase().includes(q) ||
        (c.location || '').toLowerCase().includes(q)
      );
    });
  }, [clubs, search, statusFilter]);

  return (
    <DashboardShell hideHeader>
      {() => (
        <div className="mx-auto max-w-6xl space-y-6 pt-2">
          {contextHolder}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0B0D12] dark:text-white sm:text-4xl">
              Danh Sách Câu Lạc Bộ
            </h1>

            <div className="flex flex-wrap items-center gap-2.5">
              <AppSelect
                variant="pill"
                size="sm"
                value={statusFilter}
                onChange={(val) =>
                  setStatusFilter(val as 'ALL' | 'ACTIVE' | 'INACTIVE')
                }
                options={[
                  { value: 'ALL', label: 'Tất cả trạng thái' },
                  { value: 'ACTIVE', label: 'Đang hoạt động' },
                  { value: 'INACTIVE', label: 'Tạm ngưng' },
                ]}
                className="min-w-[165px]"
              />
              <ExpandableSearch
                value={search}
                onChange={setSearch}
                placeholder="Tìm mã, tên CLB, giáo viên..."
              />
            </div>
          </div>

          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="animate-pulse space-y-4 rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-[#161B22]"
                >
                  <div className="flex items-center justify-between">
                    <div className="h-5 w-16 rounded-full bg-black/[0.08] dark:bg-white/[0.08]" />
                    <div className="h-5 w-20 rounded-full bg-black/[0.06] dark:bg-white/[0.06]" />
                  </div>
                  <div className="space-y-2">
                    <div className="h-5 w-3/4 rounded bg-black/[0.08] dark:bg-white/[0.08]" />
                    <div className="h-3.5 w-full rounded bg-black/[0.05] dark:bg-white/[0.05]" />
                  </div>
                  <div className="space-y-2 border-t border-black/8 pt-3 dark:border-white/10">
                    <div className="h-3.5 w-1/2 rounded bg-black/[0.06] dark:bg-white/[0.06]" />
                    <div className="h-3.5 w-2/3 rounded bg-black/[0.05] dark:bg-white/[0.05]" />
                  </div>
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl border border-black/10 bg-white p-12 text-center text-sm text-black/55 dark:border-white/10 dark:bg-[#161B22] dark:text-white/55">
              Không tìm thấy câu lạc bộ phù hợp.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((club) => {
                const capacityPct =
                  club.maxCapacity > 0
                    ? Math.min(
                        100,
                        Math.round((club.studentCount / club.maxCapacity) * 100),
                      )
                    : 0;

                return (
                  <Link
                    key={club.id}
                    href={`/clubs/${club.id}`}
                    className="group flex flex-col justify-between rounded-2xl border border-black/10 bg-white p-5 transition hover:border-[#F37021] dark:border-white/10 dark:bg-[#161B22] dark:hover:border-[#F37021]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-lg bg-[#F37021]/10 px-2.5 py-1 font-mono text-[11px] font-bold text-[#F37021]">
                          {club.code}
                        </span>
                        <div className="flex items-center gap-2.5">
                          {club.isActive ? (
                            <span
                              className="relative flex h-2.5 w-2.5"
                              title="Đang hoạt động"
                              aria-label="Đang hoạt động"
                            >
                              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
                            </span>
                          ) : (
                            <span
                              className="inline-flex h-2.5 w-2.5 rounded-full bg-neutral-400 dark:bg-neutral-600"
                              title="Tạm ngưng"
                              aria-label="Tạm ngưng"
                            />
                          )}
                          <ArrowUpRight className="h-4 w-4 text-black/35 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#F37021] dark:text-white/35" />
                        </div>
                      </div>

                      <h2 className="mt-3.5 font-display text-lg font-bold tracking-tight text-[#0B0D12] group-hover:text-[#F37021] dark:text-white">
                        {club.name}
                      </h2>

                      {club.description && (
                        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-black/60 dark:text-white/60">
                          {club.description}
                        </p>
                      )}
                    </div>

                    <div className="mt-5 space-y-3 border-t border-black/8 pt-4 dark:border-white/10">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-black/65 dark:text-white/65">
                        <span className="inline-flex items-center gap-1.5 truncate">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#F37021]" />
                          <span className="truncate">
                            {club.location || 'Chưa cập nhật phòng'}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarClock className="h-3.5 w-3.5 shrink-0 text-[#F37021]" />
                          <span>{club.scheduleRule || 'Theo lịch tuần'}</span>
                        </span>
                      </div>

                      <div>
                        <div className="mb-1.5 flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B0D12] dark:text-white">
                            <Users className="h-3.5 w-3.5 text-black/45 dark:text-white/45" />
                            <span className="tabular-nums">
                              {club.studentCount}/{club.maxCapacity} học sinh
                            </span>
                          </span>
                          <span className="font-mono text-xs font-bold tabular-nums text-[#F37021]">
                            {club.attendanceRate}% chuyên cần
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.08]">
                          <div
                            className="h-full rounded-full bg-[#F37021] transition-all"
                            style={{ width: `${capacityPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}
    </DashboardShell>
  );
}

