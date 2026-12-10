'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { HomeroomStudentItem } from '@scms/shared';
import { MapPin } from 'lucide-react';
import AppSelect from '@/components/AppSelect';
import DashboardShell from '@/components/DashboardShell';
import ExpandableSearch from '@/components/ExpandableSearch';
import { fetchWithAuth } from '@/lib/api';
import { useNotify } from '@/lib/useNotify';

export default function HomeroomStudentsPage() {
  const [selectedClass, setSelectedClass] = useState<string>('');
  const [lockedClass, setLockedClass] = useState<string | null>(null);
  const [classes, setClasses] = useState<string[]>([]);
  const [students, setStudents] = useState<HomeroomStudentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [notifyApi, contextHolder] = useNotify();

  const loadStudents = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedClass) params.set('className', selectedClass);
      const res = await fetchWithAuth(`/homeroom/students?${params.toString()}`);
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message || 'Không thể tải danh sách học sinh.');
      }
      const data = (await res.json()) as {
        lockedClass: string | null;
        classes: string[];
        students: HomeroomStudentItem[];
      };
      setLockedClass(data.lockedClass);
      setClasses(data.classes || []);
      setStudents(data.students || []);
    } catch (err) {
      notifyApi.error({
        title: 'Lỗi tải dữ liệu',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setLoading(false);
    }
  }, [selectedClass, notifyApi]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.mshs.toLowerCase().includes(q) ||
        s.fullName.toLowerCase().includes(q) ||
        s.clubs.some((c) => c.clubName.toLowerCase().includes(q)),
    );
  }, [students, search]);

  return (
    <DashboardShell hideHeader>
      {() => (
        <div className="mx-auto max-w-6xl space-y-6 pt-2">
          {contextHolder}

          <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0B0D12] dark:text-white sm:text-4xl">
            Học Sinh Tham Gia CLB
          </h1>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-[#161B22]">
            <div className="flex items-center gap-3">
              {lockedClass ? (
                <span className="rounded-full bg-orange-50 px-3.5 py-1.5 text-xs font-bold text-[#F37021] dark:bg-[#F37021]/15">
                  Lớp {lockedClass}
                </span>
              ) : (
                <AppSelect
                  variant="pill"
                  size="sm"
                  value={selectedClass}
                  onChange={setSelectedClass}
                  options={[
                    { value: '', label: 'Tất cả các lớp' },
                    ...classes.map((cls) => ({
                      value: cls,
                      label: `Lớp ${cls}`,
                    })),
                  ]}
                  className="min-w-[160px]"
                />
              )}
            </div>

            <ExpandableSearch
              value={search}
              onChange={setSearch}
              placeholder="Tìm MSHS, họ tên hoặc CLB..."
            />
          </div>

          {loading ? (
            <div className="overflow-hidden rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-[#161B22]">
              <div className="animate-pulse space-y-3.5">
                <div className="grid grid-cols-5 gap-4 border-b border-black/10 pb-3 dark:border-white/10">
                  <div className="h-3.5 w-16 rounded bg-black/10 dark:bg-white/10" />
                  <div className="h-3.5 w-28 rounded bg-black/10 dark:bg-white/10" />
                  <div className="h-3.5 w-14 rounded bg-black/10 dark:bg-white/10" />
                  <div className="h-3.5 w-24 rounded bg-black/10 dark:bg-white/10" />
                  <div className="h-3.5 w-32 rounded bg-black/10 dark:bg-white/10" />
                </div>
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="grid grid-cols-5 items-center gap-4 py-2">
                    <div className="h-4 w-20 rounded bg-black/[0.07] dark:bg-white/[0.08]" />
                    <div className="h-4 w-36 rounded bg-black/[0.07] dark:bg-white/[0.08]" />
                    <div className="h-4 w-12 rounded bg-black/[0.07] dark:bg-white/[0.08]" />
                    <div className="space-y-1.5">
                      <div className="h-3.5 w-24 rounded bg-black/[0.07] dark:bg-white/[0.08]" />
                      <div className="h-3 w-20 rounded bg-black/[0.05] dark:bg-white/[0.05]" />
                    </div>
                    <div className="flex gap-1.5">
                      <div className="h-6 w-24 rounded-full bg-black/[0.07] dark:bg-white/[0.08]" />
                      <div className="h-6 w-20 rounded-full bg-black/[0.05] dark:bg-white/[0.05]" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl border border-black/10 bg-white p-10 text-center text-sm text-black/55 dark:border-white/10 dark:bg-[#161B22] dark:text-white/55">
              Không tìm thấy học sinh nào.
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#161B22]">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-black/10 bg-[#FAF9F7] text-xs font-bold uppercase tracking-wider text-black/65 dark:border-white/10 dark:bg-[#0E1117] dark:text-white/65">
                      <th className="px-5 py-3.5">MSHS</th>
                      <th className="px-5 py-3.5">Họ tên</th>
                      <th className="px-5 py-3.5">Lớp</th>
                      <th className="px-5 py-3.5">Phụ huynh</th>
                      <th className="px-5 py-3.5">CLB tham gia</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5 dark:divide-white/10">
                    {filtered.map((student) => (
                      <tr
                        key={student.id}
                        className="hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
                      >
                        <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-bold">
                          {student.mshs}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 font-semibold">
                          {student.fullName}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-xs">
                          {student.className}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-xs text-black/70 dark:text-white/75">
                          <div>{student.parentName}</div>
                          <div className="text-[11px] text-black/50 dark:text-white/50">
                            {student.parentPhone}
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          {student.clubs.length === 0 ? (
                            <span className="text-xs text-black/45 dark:text-white/45">
                              Chưa đăng ký CLB
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {student.clubs.map((club) => (
                                <div
                                  key={club.clubId}
                                  className="rounded-xl border border-orange-200 bg-orange-50/70 px-3 py-1.5 text-xs dark:border-[#F37021]/30 dark:bg-[#F37021]/15"
                                >
                                  <div className="font-bold text-[#0B0D12] dark:text-white">
                                    {club.clubName}
                                  </div>
                                  {club.location && (
                                    <div className="mt-0.5 flex items-center gap-1 text-[11px] text-black/55 dark:text-white/60">
                                      <MapPin className="h-3 w-3 text-[#F37021]" />
                                      <span>{club.location}</span>
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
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

