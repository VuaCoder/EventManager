'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import {
  TransportHandoverStatus,
  TransportRouteItem,
  TransportRouteStudentItem,
} from '@scms/shared';
import {
  AlertTriangle,
  Bus,
  Check,
  CheckCircle2,
  Phone,
  ShieldAlert,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import AppDatePicker from '@/components/AppDatePicker';
import AppSelect from '@/components/AppSelect';
import BackButton from '@/components/BackButton';
import DashboardShell from '@/components/DashboardShell';
import ExpandableSearch from '@/components/ExpandableSearch';
import { fetchWithAuth } from '@/lib/api';
import { useNotify } from '@/lib/useNotify';

function getTodayVnDate(): string {
  return new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
}

const HANDOVER_META: Record<
  TransportHandoverStatus,
  { label: string; badgeClass: string }
> = {
  PENDING: {
    label: 'Chưa bàn giao',
    badgeClass:
      'bg-neutral-500/12 text-neutral-700 dark:bg-white/10 dark:text-white/75',
  },
  HANDED_OVER: {
    label: 'Đã bàn giao',
    badgeClass:
      'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
  },
  NEEDS_VERIFICATION: {
    label: 'Cần xác minh',
    badgeClass:
      'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  },
  ALERT: {
    label: 'Cảnh báo',
    badgeClass: 'bg-red-500/15 text-red-600 dark:text-red-400',
  },
};

export default function TransportRouteDetailPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const routeId = params?.id;

  const [date, setDate] = useState<string>(
    () => searchParams.get('date') || getTodayVnDate(),
  );
  const [route, setRoute] = useState<TransportRouteItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);

  // Bulk status modal for Cần xác minh / Cảnh báo
  const [bulkModalStatus, setBulkModalStatus] =
    useState<TransportHandoverStatus | null>(null);
  const [bulkNote, setBulkNote] = useState('');
  const [updatingBulk, setUpdatingBulk] = useState(false);

  const [notifyApi, contextHolder] = useNotify();

  const loadDetail = useCallback(async () => {
    if (!routeId) return;
    setLoading(true);
    try {
      const res = await fetchWithAuth(
        `/notifications/transport/routes/${routeId}?date=${date}`,
      );
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message || 'Không thể tải thông tin tuyến xe.');
      }
      const data = (await res.json()) as {
        date: string;
        route: TransportRouteItem;
      };
      setRoute(data.route);
      const drafts: Record<string, string> = {};
      for (const s of data.route.students) {
        drafts[s.id] = s.handoverNote || '';
      }
      setNoteDrafts(drafts);
    } catch (err) {
      notifyApi.error({
        title: 'Lỗi tải tuyến xe',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setLoading(false);
    }
  }, [routeId, date, notifyApi]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const filteredStudents = useMemo(() => {
    if (!route) return [];
    const q = search.trim().toLowerCase();
    if (!q) return route.students;
    return route.students.filter(
      (s) =>
        s.mshs.toLowerCase().includes(q) ||
        s.fullName.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q) ||
        s.parentName.toLowerCase().includes(q) ||
        s.clubNames.some((c) => c.toLowerCase().includes(q)),
    );
  }, [route, search]);

  const applyBulkStatus = async (
    status: TransportHandoverStatus,
    note?: string,
  ) => {
    if (!route) return;
    setUpdatingBulk(true);
    try {
      const res = await fetchWithAuth(
        `/notifications/transport/routes/${route.id}/handover-bulk`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ date, status, note }),
        },
      );
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message || 'Không thể cập nhật trạng thái tuyến.');
      }
      notifyApi.success({
        title: `Đã cập nhật: ${HANDOVER_META[status].label}`,
        description: `Đã áp dụng cho ${route.studentCount} học sinh trên ${route.name}.`,
        placement: 'topRight',
      });
      setBulkModalStatus(null);
      setBulkNote('');
      await loadDetail();
    } catch (err) {
      notifyApi.error({
        title: 'Cập nhật thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setUpdatingBulk(false);
    }
  };

  const updateSingleStudent = async (
    student: TransportRouteStudentItem,
    status: TransportHandoverStatus,
    note: string,
  ) => {
    setSavingStudentId(student.id);
    try {
      const res = await fetchWithAuth(
        `/notifications/transport/students/${student.id}/handover`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ date, status, note }),
        },
      );
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message || 'Không thể lưu thông tin học sinh.');
      }
      setRoute((prev) =>
        prev
          ? {
              ...prev,
              students: prev.students.map((st) =>
                st.id === student.id
                  ? {
                      ...st,
                      handoverStatus: status,
                      handoverNote: note.trim() || null,
                    }
                  : st,
              ),
            }
          : prev,
      );
      notifyApi.success({
        title: 'Đã lưu trạng thái',
        description: `${student.fullName} — ${HANDOVER_META[status].label}`,
        placement: 'topRight',
      });
    } catch (err) {
      notifyApi.error({
        title: 'Lưu thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setSavingStudentId(null);
    }
  };

  return (
    <DashboardShell hideHeader>
      {() => (
        <div className="mx-auto max-w-6xl space-y-6 pt-2">
          {contextHolder}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <BackButton href="/transport" label="Danh sách xe tuyến" />
            <div className="flex items-center gap-2.5">
              <AppDatePicker
                variant="pill"
                size="sm"
                value={date}
                onChange={(val) => {
                  if (val) setDate(val);
                }}
              />
              <ExpandableSearch
                value={search}
                onChange={setSearch}
                placeholder="Tìm MSHS, học sinh, lớp, CLB..."
              />
            </div>
          </div>

          {loading ? (
            <div className="animate-pulse space-y-4">
              <div className="h-44 rounded-2xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#161B22]" />
              <div className="h-80 rounded-2xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#161B22]" />
            </div>
          ) : !route ? (
            <div className="rounded-2xl border border-black/10 bg-white p-12 text-center text-sm text-black/55 dark:border-white/10 dark:bg-[#161B22] dark:text-white/55">
              Không tìm thấy thông tin tuyến xe.
            </div>
          ) : (
            <>
              {/* Route Header Card with 3 Action Buttons */}
              <div className="rounded-2xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-[#161B22]">
                <div className="flex flex-col gap-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#F37021]/12 px-2.5 py-1 font-mono text-xs font-bold text-[#F37021]">
                        <Bus className="h-3.5 w-3.5" />
                        {route.code}
                      </span>
                      <span className="text-xs font-semibold text-black/55 dark:text-white/55">
                        Tập trung 16:40 • Xe chạy 16:50
                      </span>
                    </div>

                    <h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-[#0B0D12] dark:text-white sm:text-3xl">
                      {route.name}
                    </h1>

                    <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs text-black/65 dark:text-white/65">
                      <span className="inline-flex items-center gap-1.5">
                        <UserCheck className="h-3.5 w-3.5 text-[#F37021]" />
                        Tài xế: {route.driverName || 'Chưa cập nhật'}
                      </span>
                      {route.driverPhone && (
                        <span className="inline-flex items-center gap-1.5 font-mono">
                          <Phone className="h-3.5 w-3.5 text-[#F37021]" />
                          {route.driverPhone}
                        </span>
                      )}
                      {route.monitorName && (
                        <span>Giám sát: {route.monitorName}</span>
                      )}
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B0D12] dark:text-white">
                        <Users className="h-3.5 w-3.5 text-[#F37021]" />
                        {route.studentCount} học sinh đăng ký
                      </span>
                    </div>
                  </div>

                  {/* 3 Action Buttons: Đã bàn giao - Cần xác minh - Cảnh báo */}
                  <div className="flex flex-wrap items-center gap-2.5 border-t border-black/8 pt-4 dark:border-white/10">
                    <button
                      type="button"
                      disabled={updatingBulk}
                      onClick={() => applyBulkStatus('HANDED_OVER')}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-emerald-600 px-4 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Đã bàn giao</span>
                    </button>

                    <button
                      type="button"
                      disabled={updatingBulk}
                      onClick={() => {
                        setBulkNote('');
                        setBulkModalStatus('NEEDS_VERIFICATION');
                      }}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-amber-500 px-4 text-xs font-bold text-white transition hover:bg-amber-600 disabled:opacity-60"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      <span>Cần xác minh</span>
                    </button>

                    <button
                      type="button"
                      disabled={updatingBulk}
                      onClick={() => {
                        setBulkNote('');
                        setBulkModalStatus('ALERT');
                      }}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-red-600 px-4 text-xs font-bold text-white transition hover:bg-red-700 disabled:opacity-60"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>Cảnh báo</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Student Table with Trạng thái & Ghi chú */}
              <div className="overflow-hidden rounded-2xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#161B22]">
                {filteredStudents.length === 0 ? (
                  <div className="p-10 text-center text-sm text-black/55 dark:text-white/55">
                    Không có học sinh nào trên tuyến này.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-black/10 bg-[#FAF9F7] text-xs font-bold uppercase tracking-wider text-black/65 dark:border-white/10 dark:bg-[#0E1117] dark:text-white/65">
                          <th className="px-4 py-3.5">MSHS</th>
                          <th className="px-4 py-3.5">Họ tên</th>
                          <th className="px-4 py-3.5">Lớp</th>
                          <th className="px-4 py-3.5">Phụ huynh</th>
                          <th className="px-4 py-3.5">Liên hệ</th>
                          <th className="px-4 py-3.5">Trạng thái</th>
                          <th className="px-4 py-3.5">Ghi chú</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/5 dark:divide-white/10">
                        {filteredStudents.map((st) => {
                          const meta = HANDOVER_META[st.handoverStatus];
                          const draft = noteDrafts[st.id] ?? '';
                          const isSaving = savingStudentId === st.id;

                          return (
                            <tr
                              key={st.id}
                              className="hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
                            >
                              <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-bold text-[#F37021]">
                                {st.mshs}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3.5">
                                <div className="font-semibold text-[#0B0D12] dark:text-white">
                                  {st.fullName}
                                </div>
                                {st.clubNames.length > 0 && (
                                  <div className="mt-0.5 text-[11px] text-black/50 dark:text-white/50">
                                    {st.clubNames.join(', ')}
                                  </div>
                                )}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3.5 text-xs font-semibold">
                                {st.className}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3.5 text-xs">
                                {st.parentName}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3.5 text-xs text-black/65 dark:text-white/65">
                                <div className="font-mono">{st.parentPhone}</div>
                                {st.parentEmail && (
                                  <div className="text-[11px] opacity-75">
                                    {st.parentEmail}
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-3.5">
                                <div className="space-y-1.5">
                                  <AppSelect
                                    size="sm"
                                    value={st.handoverStatus}
                                    disabled={isSaving}
                                    onChange={(val) =>
                                      updateSingleStudent(
                                        st,
                                        val as TransportHandoverStatus,
                                        draft,
                                      )
                                    }
                                    options={[
                                      { value: 'PENDING', label: 'Chưa bàn giao' },
                                      { value: 'HANDED_OVER', label: 'Đã bàn giao' },
                                      {
                                        value: 'NEEDS_VERIFICATION',
                                        label: 'Cần xác minh',
                                      },
                                      { value: 'ALERT', label: 'Cảnh báo' },
                                    ]}
                                    className="min-w-[140px]"
                                  />
                                  <div className="text-[11px]">
                                    {st.needsAttention ? (
                                      <span className="font-semibold text-amber-600 dark:text-amber-400">
                                        Cần lưu ý:{' '}
                                        {st.attentionReason || 'Kiểm tra giờ về'}
                                      </span>
                                    ) : (
                                      <span className="text-black/45 dark:text-white/45">
                                        {meta.label} • Không có lưu ý
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="min-w-[200px] px-4 py-3.5">
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    value={draft}
                                    onChange={(e) =>
                                      setNoteDrafts((prev) => ({
                                        ...prev,
                                        [st.id]: e.target.value,
                                      }))
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        updateSingleStudent(
                                          st,
                                          st.handoverStatus,
                                          draft,
                                        );
                                      }
                                    }}
                                    placeholder="Nhập ghi chú..."
                                    className="w-full rounded-lg border border-black/15 bg-[#FAF9F7] px-2.5 py-1.5 text-xs text-[#0B0D12] outline-none focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117] dark:text-white dark:placeholder:text-white/40"
                                  />
                                  <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() =>
                                      updateSingleStudent(
                                        st,
                                        st.handoverStatus,
                                        draft,
                                      )
                                    }
                                    title="Lưu ghi chú"
                                    aria-label="Lưu ghi chú"
                                    className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#0B0D12] text-white transition hover:bg-[#F37021] disabled:opacity-50 dark:bg-[#F37021]"
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {/* Optional Note Modal for Cần xác minh / Cảnh báo */}
          {bulkModalStatus && route && (
            <div
              onClick={() => !updatingBulk && setBulkModalStatus(null)}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md overflow-hidden rounded-3xl border border-black/10 bg-white shadow-2xl dark:border-white/10 dark:bg-[#161B22]"
              >
                <div className="flex items-center justify-between border-b border-black/10 px-6 py-4 dark:border-white/10">
                  <h3 className="font-display text-lg font-bold text-[#0B0D12] dark:text-white">
                    {HANDOVER_META[bulkModalStatus].label} • {route.code}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setBulkModalStatus(null)}
                    className="cursor-pointer rounded-full bg-neutral-200 p-1.5 text-[#0B0D12] hover:bg-neutral-300 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    applyBulkStatus(bulkModalStatus, bulkNote);
                  }}
                  className="space-y-4 p-6"
                >
                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-black/60 dark:text-white/60">
                      Ghi chú (gửi kèm thông báo)
                    </label>
                    <textarea
                      rows={3}
                      value={bulkNote}
                      onChange={(e) => setBulkNote(e.target.value)}
                      placeholder="Ví dụ: Đang kiểm tra lại danh sách 1 học sinh xuống trễ..."
                      className="w-full rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm text-[#0B0D12] outline-none focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117] dark:text-white"
                    />
                  </div>

                  <div className="flex justify-end gap-2 border-t border-black/10 pt-4 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setBulkModalStatus(null)}
                      className="cursor-pointer rounded-xl border border-black/15 px-4 py-2 text-xs font-semibold text-black/70 hover:bg-black/5 dark:border-white/15 dark:text-white/75"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      disabled={updatingBulk}
                      className={`cursor-pointer rounded-xl px-5 py-2 text-xs font-bold text-white transition disabled:opacity-60 ${
                        bulkModalStatus === 'ALERT'
                          ? 'bg-red-600 hover:bg-red-700'
                          : 'bg-amber-500 hover:bg-amber-600'
                      }`}
                    >
                      {updatingBulk ? 'Đang cập nhật...' : 'Xác nhận'}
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
