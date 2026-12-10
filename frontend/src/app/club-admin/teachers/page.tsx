'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  ClubTeacherClubGroup,
  ClubTeacherOption,
  USER_ROLE_LABELS,
} from '@scms/shared';
import { Plus, UserPlus, X } from 'lucide-react';
import AppSelect from '@/components/AppSelect';
import DashboardShell from '@/components/DashboardShell';
import { fetchWithAuth } from '@/lib/api';
import { useNotify } from '@/lib/useNotify';

export default function ClubTeachersPage() {
  const [clubs, setClubs] = useState<ClubTeacherClubGroup[]>([]);
  const [availableTeachers, setAvailableTeachers] = useState<
    ClubTeacherOption[]
  >([]);
  const [loading, setLoading] = useState(true);

  const [assignModalClub, setAssignModalClub] =
    useState<ClubTeacherClubGroup | null>(null);
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [isLead, setIsLead] = useState(false);
  const [saving, setSaving] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<{
    assignmentId: string;
    teacherName: string;
    clubName: string;
  } | null>(null);
  const [removing, setRemoving] = useState(false);

  const [notifyApi, contextHolder] = useNotify();

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchWithAuth('/schedule/club-teachers');
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message || 'Không thể tải danh sách giáo viên.');
      }
      const data = (await res.json()) as {
        clubs: ClubTeacherClubGroup[];
        availableTeachers: ClubTeacherOption[];
      };
      setClubs(data.clubs || []);
      setAvailableTeachers(data.availableTeachers || []);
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
    loadData();
  }, [loadData]);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModalClub || !selectedTeacherId) return;
    setSaving(true);
    try {
      const res = await fetchWithAuth('/schedule/club-teachers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clubId: assignModalClub.clubId,
          teacherId: selectedTeacherId,
          isLead,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message || 'Phân công thất bại.');
      }
      notifyApi.success({
        title: 'Đã phân công giáo viên',
        placement: 'topRight',
      });
      setAssignModalClub(null);
      setSelectedTeacherId('');
      setIsLead(false);
      await loadData();
    } catch (err) {
      notifyApi.error({
        title: 'Phân công thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmRemove = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      const res = await fetchWithAuth(
        `/schedule/club-teachers/${removeTarget.assignmentId}`,
        { method: 'DELETE' },
      );
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message || 'Không thể gỡ phân công.');
      }
      notifyApi.success({
        title: 'Đã gỡ giáo viên khỏi CLB',
        placement: 'topRight',
      });
      setRemoveTarget(null);
      await loadData();
    } catch (err) {
      notifyApi.error({
        title: 'Thao tác thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setRemoving(false);
    }
  };

  return (
    <DashboardShell hideHeader>
      {() => (
        <div className="mx-auto max-w-6xl space-y-6 pt-2">
          {contextHolder}

          <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0B0D12] dark:text-white sm:text-4xl">
            Giáo Viên Phụ Trách
          </h1>

          {loading ? (
            <div className="overflow-hidden rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-[#161B22]">
              <div className="animate-pulse space-y-4">
                <div className="grid grid-cols-4 gap-4 border-b border-black/10 pb-3 dark:border-white/10">
                  <div className="h-3.5 w-14 rounded bg-black/10 dark:bg-white/10" />
                  <div className="h-3.5 w-32 rounded bg-black/10 dark:bg-white/10" />
                  <div className="h-3.5 w-36 rounded bg-black/10 dark:bg-white/10" />
                  <div className="ml-auto h-3.5 w-20 rounded bg-black/10 dark:bg-white/10" />
                </div>
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="grid grid-cols-4 items-center gap-4 py-2.5">
                    <div className="h-4 w-16 rounded bg-black/[0.07] dark:bg-white/[0.08]" />
                    <div className="h-4 w-40 rounded bg-black/[0.07] dark:bg-white/[0.08]" />
                    <div className="flex flex-wrap gap-2">
                      <div className="h-7 w-28 rounded-full bg-black/[0.07] dark:bg-white/[0.08]" />
                      <div className="h-7 w-24 rounded-full bg-black/[0.05] dark:bg-white/[0.05]" />
                    </div>
                    <div className="ml-auto h-8 w-28 rounded-full bg-black/[0.08] dark:bg-white/[0.08]" />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#161B22]">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-black/10 bg-[#FAF9F7] text-xs font-bold uppercase tracking-wider text-black/65 dark:border-white/10 dark:bg-[#0E1117] dark:text-white/65">
                      <th className="px-5 py-3.5">Mã CLB</th>
                      <th className="px-5 py-3.5">Tên câu lạc bộ</th>
                      <th className="px-5 py-3.5">Giáo viên phụ trách</th>
                      <th className="px-5 py-3.5 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5 dark:divide-white/10">
                    {clubs.map((club) => (
                      <tr
                        key={club.clubId}
                        className="hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
                      >
                        <td className="whitespace-nowrap px-5 py-4 font-mono text-xs font-bold text-[#F37021]">
                          {club.clubCode}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 font-semibold">
                          <div>{club.clubName}</div>
                          {club.location && (
                            <div className="text-[11px] font-normal opacity-55">
                              {club.location}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-4">
                          {club.teachers.length === 0 ? (
                            <span className="text-xs opacity-45">
                              Chưa phân công giáo viên
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {club.teachers.map((t) => (
                                <div
                                  key={t.assignmentId}
                                  className="inline-flex items-center gap-2 rounded-xl border border-black/10 bg-[#FAF9F7] px-3 py-1.5 text-xs dark:border-white/10 dark:bg-[#0E1117]"
                                >
                                  <span className="font-semibold">
                                    {t.fullName}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRemoveTarget({
                                        assignmentId: t.assignmentId,
                                        teacherName: t.fullName,
                                        clubName: club.clubName,
                                      })
                                    }
                                    title="Gỡ khỏi CLB"
                                    aria-label={`Gỡ ${t.fullName} khỏi ${club.clubName}`}
                                    className="cursor-pointer rounded-full p-0.5 text-black/45 transition hover:bg-red-500/10 hover:text-red-500 dark:text-white/50 dark:hover:text-red-400"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setAssignModalClub(club);
                              setSelectedTeacherId(availableTeachers[0]?.id || '');
                              setIsLead(club.teachers.length === 0);
                            }}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#0B0D12] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#F37021] dark:bg-[#F37021] dark:hover:bg-[#d95f18]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Phân công</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {removeTarget && (
            <div
              onClick={() => !removing && setRemoveTarget(null)}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm rounded-3xl border border-black/10 bg-white p-6 shadow-2xl dark:border-white/10 dark:bg-[#161B22]"
              >
                <h3 className="font-display text-lg font-bold text-[#0B0D12] dark:text-white">
                  Xác nhận gỡ giáo viên
                </h3>
                <p className="mt-2 text-sm text-black/65 dark:text-white/65">
                  Bạn có chắc chắn muốn gỡ{' '}
                  <span className="font-bold text-[#0B0D12] dark:text-white">
                    {removeTarget.teacherName}
                  </span>{' '}
                  khỏi{' '}
                  <span className="font-bold text-[#0B0D12] dark:text-white">
                    {removeTarget.clubName}
                  </span>
                  ?
                </p>
                <div className="mt-6 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    disabled={removing}
                    onClick={() => setRemoveTarget(null)}
                    className="cursor-pointer rounded-xl border border-black/15 bg-white px-4 py-2 text-xs font-semibold text-[#0B0D12] transition hover:bg-black/5 disabled:opacity-60 dark:border-white/15 dark:bg-[#0E1117] dark:text-white dark:hover:bg-white/10"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    disabled={removing}
                    onClick={handleConfirmRemove}
                    className="cursor-pointer rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-red-700 disabled:opacity-60"
                  >
                    {removing ? 'Đang gỡ...' : 'Xác nhận gỡ'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {assignModalClub && (
            <div
              onClick={() => setAssignModalClub(null)}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md overflow-hidden rounded-3xl border border-black/10 bg-white shadow-2xl dark:border-white/10 dark:bg-[#161B22]"
              >
                <div className="flex items-center justify-between border-b border-black/10 px-6 py-4 dark:border-white/10">
                  <div className="flex items-center gap-2">
                    <UserPlus className="h-4 w-4 text-[#F37021]" />
                    <h3 className="font-display text-base font-bold">
                      Phân công: {assignModalClub.clubName}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAssignModalClub(null)}
                    className="cursor-pointer rounded-full bg-neutral-200 p-1.5 text-[#0B0D12] hover:bg-neutral-300 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <form onSubmit={handleAssign} className="space-y-4 p-6">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider opacity-60">
                      Chọn giáo viên
                    </label>
                    <AppSelect
                      value={selectedTeacherId}
                      onChange={setSelectedTeacherId}
                      placeholder="-- Chọn giáo viên --"
                      showSearch
                      popupMatchSelectWidth
                      className="w-full"
                      options={[
                        { value: '', label: '-- Chọn giáo viên --' },
                        ...availableTeachers.map((t) => ({
                          value: t.id,
                          label: `${t.fullName} (${USER_ROLE_LABELS[t.role] || t.role})`,
                        })),
                      ]}
                    />
                  </div>

                  <label className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={isLead}
                      onChange={(e) => setIsLead(e.target.checked)}
                      className="h-4 w-4 accent-[#F37021]"
                    />
                    <span>Đặt làm giáo viên phụ trách chính</span>
                  </label>

                  <div className="flex justify-end border-t border-black/10 pt-4 dark:border-white/10">
                    <button
                      type="submit"
                      disabled={saving}
                      className="cursor-pointer rounded-xl bg-[#F37021] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#d95f18] disabled:opacity-60"
                    >
                      {saving ? 'Đang lưu...' : 'Xác nhận phân công'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}
    </DashboardShell>
  );
}

