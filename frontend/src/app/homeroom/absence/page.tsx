'use client';

import { useCallback, useEffect, useState } from 'react';
import { HomeroomAbsenceTargetItem } from '@scms/shared';
import { UserX, X } from 'lucide-react';
import AppDatePicker from '@/components/AppDatePicker';
import AppSelect from '@/components/AppSelect';
import DashboardShell from '@/components/DashboardShell';
import { fetchWithAuth } from '@/lib/api';
import { useNotify } from '@/lib/useNotify';

function getTodayVnDate(): string {
  return new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
}

const STATUS_LABEL: Record<string, { text: string; className: string }> = {
  PRESENT: { text: 'Có mặt', className: 'bg-emerald-50 text-emerald-700' },
  LATE: { text: 'Đi muộn', className: 'bg-amber-50 text-amber-700' },
  ABSENT_EXCUSED: { text: 'Vắng có phép', className: 'bg-sky-50 text-sky-700' },
  ABSENT_UNEXCUSED: {
    text: 'Vắng không phép',
    className: 'bg-red-50 text-red-600',
  },
};

export default function HomeroomAbsencePage() {
  const [date, setDate] = useState<string>(getTodayVnDate);
  const [selectedClass, setSelectedClass] = useState<string>('');
  const [lockedClass, setLockedClass] = useState<string | null>(null);
  const [classes, setClasses] = useState<string[]>([]);
  const [items, setItems] = useState<HomeroomAbsenceTargetItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalItem, setModalItem] = useState<HomeroomAbsenceTargetItem | null>(
    null,
  );
  const [absenceStatus, setAbsenceStatus] = useState<
    'ABSENT_EXCUSED' | 'ABSENT_UNEXCUSED'
  >('ABSENT_EXCUSED');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [notifyApi, contextHolder] = useNotify();

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ date });
      if (selectedClass) params.set('className', selectedClass);
      const res = await fetchWithAuth(`/homeroom/absences?${params.toString()}`);
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message || 'Không thể tải danh sách.');
      }
      const data = (await res.json()) as {
        lockedClass: string | null;
        classes: string[];
        items: HomeroomAbsenceTargetItem[];
      };
      setLockedClass(data.lockedClass);
      setClasses(data.classes || []);
      setItems(data.items || []);
    } catch (err) {
      notifyApi.error({
        title: 'Lỗi tải dữ liệu',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setLoading(false);
    }
  }, [date, selectedClass, notifyApi]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalItem || reason.trim().length < 2) {
      notifyApi.warning({
        title: 'Thiếu lý do',
        description: 'Vui lòng nhập lý do vắng.',
        placement: 'topRight',
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetchWithAuth('/homeroom/report-absence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: modalItem.studentId,
          sessionId: modalItem.sessionId,
          status: absenceStatus,
          reason: reason.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        throw new Error(data.message || 'Không thể báo vắng.');
      }

      notifyApi.success({
        title: 'Đã báo vắng thành công',
        description: `Đã cập nhật trạng thái vắng cho ${modalItem.fullName}.`,
        placement: 'topRight',
      });
      setModalItem(null);
      setReason('');
      await loadData();
    } catch (err) {
      notifyApi.error({
        title: 'Báo vắng thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardShell hideHeader>
      {() => (
        <div className="mx-auto max-w-6xl space-y-6 pt-2">
          {contextHolder}

          <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0B0D12] dark:text-white sm:text-4xl">
            Báo Vắng Trực Tiếp
          </h1>

          {/* Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-[#161B22]">
            <div className="flex flex-wrap items-center gap-3">
              <AppDatePicker
                variant="pill"
                size="sm"
                value={date}
                onChange={(val) => {
                  if (val) setDate(val);
                }}
              />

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
          </div>

          {/* Table */}
          {loading ? (
            <div className="overflow-hidden rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-[#161B22]">
              <div className="animate-pulse space-y-3.5">
                <div className="grid grid-cols-6 gap-4 border-b border-black/10 pb-3 dark:border-white/10">
                  <div className="h-3.5 w-24 rounded bg-black/10 dark:bg-white/10" />
                  <div className="h-3.5 w-28 rounded bg-black/10 dark:bg-white/10" />
                  <div className="h-3.5 w-20 rounded bg-black/10 dark:bg-white/10" />
                  <div className="h-3.5 w-20 rounded bg-black/10 dark:bg-white/10" />
                  <div className="h-3.5 w-16 rounded bg-black/10 dark:bg-white/10" />
                  <div className="ml-auto h-3.5 w-16 rounded bg-black/10 dark:bg-white/10" />
                </div>
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="grid grid-cols-6 items-center gap-4 py-2">
                    <div className="space-y-1.5">
                      <div className="h-4 w-32 rounded bg-black/[0.07] dark:bg-white/[0.08]" />
                      <div className="h-3 w-20 rounded bg-black/[0.05] dark:bg-white/[0.05]" />
                    </div>
                    <div className="space-y-1.5">
                      <div className="h-4 w-28 rounded bg-black/[0.07] dark:bg-white/[0.08]" />
                      <div className="h-3 w-20 rounded bg-black/[0.05] dark:bg-white/[0.05]" />
                    </div>
                    <div className="h-4 w-16 rounded bg-black/[0.07] dark:bg-white/[0.08]" />
                    <div className="h-6 w-20 rounded-full bg-black/[0.07] dark:bg-white/[0.08]" />
                    <div className="h-4 w-24 rounded bg-black/[0.05] dark:bg-white/[0.05]" />
                    <div className="ml-auto h-8 w-24 rounded-xl bg-black/[0.08] dark:bg-white/[0.08]" />
                  </div>
                ))}
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-black/10 bg-white p-10 text-center text-sm text-black/55 dark:border-white/10 dark:bg-[#161B22] dark:text-white/55">
              Không có buổi sinh hoạt CLB nào của lớp trong ngày đã chọn.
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
                      <th className="px-5 py-3.5">Câu lạc bộ</th>
                      <th className="px-5 py-3.5">Khung giờ</th>
                      <th className="px-5 py-3.5">Trạng thái</th>
                      <th className="px-5 py-3.5">Lý do</th>
                      <th className="px-5 py-3.5 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5 dark:divide-white/10">
                    {items.map((item) => {
                      const badge =
                        STATUS_LABEL[item.status] || STATUS_LABEL.PRESENT;
                      return (
                        <tr
                          key={`${item.sessionId}-${item.studentId}`}
                          className="hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
                        >
                          <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-bold">
                            {item.mshs}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 font-semibold">
                            {item.fullName}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-xs">
                            {item.className}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-xs font-semibold">
                            {item.clubName}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-xs text-black/65 dark:text-white/65">
                            {item.startTime} – {item.endTime}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5">
                            <span
                              className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badge.className}`}
                            >
                              {badge.text}
                            </span>
                          </td>
                          <td className="max-w-[200px] truncate px-5 py-3.5 text-xs text-black/65 dark:text-white/65">
                            {item.parentRequestReason || '—'}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setModalItem(item);
                                setAbsenceStatus(
                                  item.status === 'ABSENT_UNEXCUSED'
                                    ? 'ABSENT_UNEXCUSED'
                                    : 'ABSENT_EXCUSED',
                                );
                                setReason(item.parentRequestReason || '');
                              }}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#0B0D12] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#F37021] dark:bg-[#F37021] dark:hover:bg-[#d95f18]"
                            >
                              <UserX className="h-3.5 w-3.5" />
                              <span>Báo vắng</span>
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

          {/* Report Absence Modal */}
          {modalItem && (
            <div
              onClick={() => setModalItem(null)}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md overflow-hidden rounded-3xl border border-black/10 bg-white shadow-2xl dark:border-white/10 dark:bg-[#161B22]"
              >
                <div className="flex items-center justify-between border-b border-black/10 px-6 py-4 dark:border-white/10">
                  <h3 className="font-display text-lg font-bold text-[#0B0D12] dark:text-white">
                    Báo vắng trực tiếp
                  </h3>
                  <button
                    type="button"
                    onClick={() => setModalItem(null)}
                    className="cursor-pointer rounded-full bg-neutral-200 p-1.5 text-[#0B0D12] hover:bg-neutral-300 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
                    aria-label="Đóng"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <form onSubmit={handleReportSubmit} className="space-y-4 p-6">
                  <div className="rounded-xl bg-[#FAF9F7] p-3 text-xs dark:bg-[#0E1117]">
                    <div className="font-bold text-[#0B0D12] dark:text-white">
                      {modalItem.fullName} ({modalItem.mshs})
                    </div>
                    <div className="mt-0.5 text-black/60 dark:text-white/60">
                      {modalItem.clubName} • {modalItem.startTime} –{' '}
                      {modalItem.endTime}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-black/60 dark:text-white/60">
                      Loại vắng
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        {
                          value: 'ABSENT_EXCUSED' as const,
                          label: 'Vắng có phép',
                        },
                        {
                          value: 'ABSENT_UNEXCUSED' as const,
                          label: 'Vắng không phép',
                        },
                      ].map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setAbsenceStatus(opt.value)}
                          className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-bold transition ${
                            absenceStatus === opt.value
                              ? 'border-[#F37021] bg-[#F37021] text-white'
                              : 'border-black/15 bg-white text-[#0B0D12] dark:border-white/15 dark:bg-[#0E1117] dark:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-black/60 dark:text-white/60">
                      Lý do vắng
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Nhập lý do phụ huynh / giáo viên báo vắng..."
                      className="w-full rounded-xl border border-black/15 bg-white px-3.5 py-2 text-sm text-[#0B0D12] outline-none focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117] dark:text-white dark:placeholder:text-white/40"
                    />
                  </div>

                  <div className="flex justify-end border-t border-black/10 pt-4 dark:border-white/10">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="cursor-pointer rounded-xl bg-[#F37021] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#d95f18] disabled:opacity-60"
                    >
                      {submitting ? 'Đang gửi...' : 'Xác nhận báo vắng'}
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

