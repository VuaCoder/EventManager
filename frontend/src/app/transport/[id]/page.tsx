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
  CheckCircle2,
  Phone,
  ShieldAlert,
  UserCheck,
  Users,
} from 'lucide-react';
import AppDatePicker from '@/components/AppDatePicker';
import BackButton from '@/components/BackButton';
import DashboardShell from '@/components/DashboardShell';
import ExpandableSearch from '@/components/ExpandableSearch';
import { fetchWithAuth } from '@/lib/api';
import { useNotify } from '@/lib/useNotify';

function getTodayVnDate(): string {
  return new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
}

const STATUS_BUTTONS: {
  value: TransportHandoverStatus;
  label: string;
  activeClass: string;
  icon: React.ReactNode;
}[] = [
  {
    value: 'HANDED_OVER',
    label: 'Đã bàn giao',
    activeClass: 'bg-emerald-600 text-white shadow-2xs',
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
  },
  {
    value: 'NEEDS_VERIFICATION',
    label: 'Cần xác minh',
    activeClass: 'bg-amber-500 text-white shadow-2xs',
    icon: <ShieldAlert className="h-3.5 w-3.5" />,
  },
  {
    value: 'ALERT',
    label: 'Cảnh báo',
    activeClass: 'bg-red-600 text-white shadow-2xs',
    icon: <AlertTriangle className="h-3.5 w-3.5" />,
  },
];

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
  const [statusDrafts, setStatusDrafts] = useState<
    Record<string, TransportHandoverStatus>
  >({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);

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
      const nextStatuses: Record<string, TransportHandoverStatus> = {};
      const nextNotes: Record<string, string> = {};
      for (const s of data.route.students) {
        nextStatuses[s.id] = s.handoverStatus;
        nextNotes[s.id] = s.handoverNote || '';
      }
      setStatusDrafts(nextStatuses);
      setNoteDrafts(nextNotes);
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

  const handoverSummary = useMemo(() => {
    if (!route) {
      return { handedOver: 0, needsVerification: 0, alert: 0, pending: 0 };
    }
    let handedOver = 0;
    let needsVerification = 0;
    let alert = 0;
    let pending = 0;
    for (const s of route.students) {
      const st = statusDrafts[s.id] ?? s.handoverStatus;
      if (st === 'HANDED_OVER') handedOver += 1;
      else if (st === 'NEEDS_VERIFICATION') needsVerification += 1;
      else if (st === 'ALERT') alert += 1;
      else pending += 1;
    }
    return { handedOver, needsVerification, alert, pending };
  }, [route, statusDrafts]);

  const saveStudentHandover = async (student: TransportRouteStudentItem) => {
    const status = statusDrafts[student.id] ?? student.handoverStatus;
    const note = noteDrafts[student.id] ?? '';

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
        title: 'Đã lưu thông tin',
        description: `Đã cập nhật và gửi thông báo trạng thái cho ${student.fullName}.`,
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
              <div className="h-36 rounded-2xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#161B22]" />
              <div className="h-80 rounded-2xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#161B22]" />
            </div>
          ) : !route ? (
            <div className="rounded-2xl border border-black/10 bg-white p-12 text-center text-sm text-black/55 dark:border-white/10 dark:bg-[#161B22] dark:text-white/55">
              Không tìm thấy thông tin tuyến xe.
            </div>
          ) : (
            <>
              {/* Route Header Card */}
              <div className="rounded-2xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-[#161B22]">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#F37021]/12 px-2.5 py-1 font-mono text-xs font-bold text-[#F37021]">
                        <Bus className="h-3.5 w-3.5" />
                        {route.code}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-black/60 dark:text-white/60">
                        <Users className="h-3.5 w-3.5 text-[#F37021]" />
                        {route.studentCount} học sinh đăng ký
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
                    </div>
                  </div>

                  {/* Inside route detail: show handover counts */}
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                    <span className="rounded-full bg-emerald-500/12 px-3 py-1 text-emerald-700 dark:text-emerald-400">
                      Đã bàn giao: <strong className="tabular-nums">{handoverSummary.handedOver}</strong>
                    </span>
                    <span className="rounded-full bg-amber-500/12 px-3 py-1 text-amber-700 dark:text-amber-400">
                      Cần xác minh: <strong className="tabular-nums">{handoverSummary.needsVerification}</strong>
                    </span>
                    <span className="rounded-full bg-red-500/12 px-3 py-1 text-red-600 dark:text-red-400">
                      Cảnh báo: <strong className="tabular-nums">{handoverSummary.alert}</strong>
                    </span>
                  </div>
                </div>
              </div>

              {/* Student Table with Icon Status Buttons & Lưu Button */}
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
                          const currentStatus =
                            statusDrafts[st.id] ?? st.handoverStatus;
                          const draftNote = noteDrafts[st.id] ?? '';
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
                                  <div className="inline-flex items-center gap-1 rounded-xl border border-black/10 bg-[#FAF9F7] p-1 dark:border-white/10 dark:bg-[#0E1117]">
                                    {STATUS_BUTTONS.map((opt) => {
                                      const active =
                                        currentStatus === opt.value;
                                      return (
                                        <button
                                          key={opt.value}
                                          type="button"
                                          disabled={isSaving}
                                          onClick={() =>
                                            setStatusDrafts((prev) => ({
                                              ...prev,
                                              [st.id]: opt.value,
                                            }))
                                          }
                                          title={opt.label}
                                          aria-label={opt.label}
                                          className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg transition disabled:cursor-not-allowed ${
                                            active
                                              ? opt.activeClass
                                              : 'text-black/45 hover:bg-black/5 hover:text-black dark:text-white/45 dark:hover:bg-white/10 dark:hover:text-white'
                                          }`}
                                        >
                                          {opt.icon}
                                        </button>
                                      );
                                    })}
                                  </div>

                                  <div className="text-[11px]">
                                    {st.needsAttention ? (
                                      <span className="font-semibold text-amber-600 dark:text-amber-400">
                                        Cần lưu ý:{' '}
                                        {st.attentionReason || 'Kiểm tra giờ về'}
                                      </span>
                                    ) : (
                                      <span className="text-black/45 dark:text-white/45">
                                        Không có lưu ý
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="min-w-[230px] px-4 py-3.5">
                                <div className="flex items-center gap-2">
                                  <input
                                    type="text"
                                    value={draftNote}
                                    onChange={(e) =>
                                      setNoteDrafts((prev) => ({
                                        ...prev,
                                        [st.id]: e.target.value,
                                      }))
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        saveStudentHandover(st);
                                      }
                                    }}
                                    placeholder="Nhập ghi chú..."
                                    className="w-full rounded-lg border border-black/15 bg-[#FAF9F7] px-2.5 py-1.5 text-xs text-[#0B0D12] outline-none focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117] dark:text-white dark:placeholder:text-white/40"
                                  />
                                  <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() => saveStudentHandover(st)}
                                    className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#0B0D12] px-3 text-xs font-bold text-white transition hover:bg-[#F37021] disabled:opacity-50 dark:bg-[#F37021] dark:hover:bg-[#d95f18]"
                                  >
                                    {isSaving ? 'Đang lưu...' : 'Lưu'}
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
        </div>
      )}
    </DashboardShell>
  );
}
