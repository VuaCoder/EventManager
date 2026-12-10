'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { TransportRouteItem } from '@scms/shared';
import { AlertTriangle, Bus, Phone, Send, UserCheck, Users, X } from 'lucide-react';
import DashboardShell from '@/components/DashboardShell';
import ExpandableSearch from '@/components/ExpandableSearch';
import { fetchWithAuth } from '@/lib/api';
import { useNotify } from '@/lib/useNotify';

export default function TransportPage() {
  const [routes, setRoutes] = useState<TransportRouteItem[]>([]);
  const [selectedRouteId, setSelectedRouteId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Notify Modal
  const [notifyModalOpen, setNotifyModalOpen] = useState(false);
  const [notifyUrgent, setNotifyUrgent] = useState(false);
  const [notifySubject, setNotifySubject] = useState('');
  const [notifyBody, setNotifyBody] = useState('');
  const [sending, setSending] = useState(false);

  const [notifyApi, contextHolder] = useNotify();

  const loadRoutes = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchWithAuth('/notifications/transport/routes');
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message || 'Không thể tải danh sách tuyến xe.');
      }
      const data = (await res.json()) as { routes: TransportRouteItem[] };
      const list = data.routes || [];
      setRoutes(list);
      if (list.length > 0) {
        setSelectedRouteId((prev) =>
          prev && list.some((r) => r.id === prev) ? prev : list[0].id,
        );
      }
    } catch (err) {
      notifyApi.error({
        title: 'Lỗi tải tuyến xe',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setLoading(false);
    }
  }, [notifyApi]);

  useEffect(() => {
    loadRoutes();
  }, [loadRoutes]);

  const activeRoute = useMemo(
    () => routes.find((r) => r.id === selectedRouteId) || routes[0] || null,
    [routes, selectedRouteId],
  );

  const filteredStudents = useMemo(() => {
    if (!activeRoute) return [];
    const q = search.trim().toLowerCase();
    if (!q) return activeRoute.students;
    return activeRoute.students.filter(
      (s) =>
        s.mshs.toLowerCase().includes(q) ||
        s.fullName.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q) ||
        s.parentName.toLowerCase().includes(q),
    );
  }, [activeRoute, search]);

  const openNotifyModal = (urgent: boolean) => {
    if (!activeRoute) return;
    setNotifyUrgent(urgent);
    setNotifySubject(
      urgent
        ? `Thông báo khẩn tuyến xe ${activeRoute.name}`
        : `Thông báo lịch xe tuyến ${activeRoute.name}`,
    );
    setNotifyBody(
      urgent
        ? `Kính gửi {{parentName}},\nXe tuyến ${activeRoute.name} hiện có thay đổi đột xuất về giờ đón/trả học sinh {{studentName}} ({{className}}). Nhà trường sẽ cập nhật ngay khi xe khởi hành.`
        : `Kính gửi {{parentName}},\nThông báo lịch trình xe tuyến ${activeRoute.name} dành cho học sinh {{studentName}} ({{className}}). Vui lòng có mặt đúng giờ quy định.`,
    );
    setNotifyModalOpen(true);
  };

  const handleSendRouteNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoute) return;
    setSending(true);
    try {
      const res = await fetchWithAuth('/notifications/transport/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          routeId: activeRoute.id,
          subject: notifySubject,
          body: notifyBody,
          sendEmailToParents: true,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message || 'Gửi thông báo thất bại.');
      }
      const data = (await res.json()) as {
        notifiedStaffCount: number;
        emailCount: number;
      };
      notifyApi.success({
        title: 'Đã gửi thông báo tuyến xe',
        description: `Đã gửi tới ${data.emailCount} phụ huynh và ${data.notifiedStaffCount} cán bộ liên quan.`,
        placement: 'topRight',
      });
      setNotifyModalOpen(false);
    } catch (err) {
      notifyApi.error({
        title: 'Gửi thông báo thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <DashboardShell hideHeader>
      {() => (
        <div className="mx-auto max-w-6xl space-y-6 pt-2">
          {contextHolder}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0B0D12] dark:text-white sm:text-4xl">
              Xe Tuyến
            </h1>
            <ExpandableSearch
              value={search}
              onChange={setSearch}
              placeholder="Tìm MSHS, học sinh, phụ huynh..."
            />
          </div>

          {loading ? (
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="animate-pulse space-y-3 lg:col-span-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-24 rounded-2xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#161B22]"
                  />
                ))}
              </div>
              <div className="animate-pulse space-y-4 rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-[#161B22] lg:col-span-8">
                <div className="h-7 w-56 rounded bg-black/[0.08] dark:bg-white/[0.08]" />
                <div className="h-4 w-72 rounded bg-black/[0.05] dark:bg-white/[0.05]" />
                <div className="space-y-3 pt-4">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-10 rounded-xl bg-black/[0.05] dark:bg-white/[0.05]"
                    />
                  ))}
                </div>
              </div>
            </div>
          ) : routes.length === 0 ? (
            <div className="rounded-2xl border border-black/10 bg-white p-12 text-center text-sm text-black/55 dark:border-white/10 dark:bg-[#161B22] dark:text-white/55">
              Chưa có tuyến xe nào được cấu hình.
            </div>
          ) : (
            <div className="grid gap-5 lg:grid-cols-12">
              {/* Route Selector Column */}
              <div className="space-y-2.5 lg:col-span-4">
                {routes.map((route) => {
                  const selected = activeRoute?.id === route.id;
                  return (
                    <button
                      key={route.id}
                      type="button"
                      onClick={() => setSelectedRouteId(route.id)}
                      className={`w-full cursor-pointer rounded-2xl border p-4 text-left transition ${
                        selected
                          ? 'border-[#F37021] bg-orange-50/50 dark:bg-[#F37021]/12'
                          : 'border-black/10 bg-white hover:border-black/25 dark:border-white/10 dark:bg-[#161B22] dark:hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[#F37021]">
                          <Bus className="h-3.5 w-3.5" />
                          {route.code}
                        </span>
                        <span className="rounded-full bg-black/[0.05] px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-[#0B0D12] dark:bg-white/10 dark:text-white">
                          {route.studentCount} HS
                        </span>
                      </div>
                      <div className="mt-1.5 font-display text-base font-bold text-[#0B0D12] dark:text-white">
                        {route.name}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-black/60 dark:text-white/60">
                        {route.driverName && (
                          <span>Tài xế: {route.driverName}</span>
                        )}
                        {route.monitorName && (
                          <span>Giám sát: {route.monitorName}</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Active Route Details + Students */}
              {activeRoute && (
                <div className="space-y-4 lg:col-span-8">
                  <div className="rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-[#161B22]">
                    <div className="flex flex-col gap-4">
                      <div>
                        <span className="font-mono text-xs font-bold text-[#F37021]">
                          {activeRoute.code}
                        </span>
                        <h2 className="mt-0.5 font-display text-xl font-bold text-[#0B0D12] dark:text-white">
                          {activeRoute.name}
                        </h2>
                        <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-black/65 dark:text-white/65">
                          <span className="inline-flex items-center gap-1.5">
                            <UserCheck className="h-3.5 w-3.5 text-[#F37021]" />
                            Tài xế: {activeRoute.driverName || 'Chưa cập nhật'}
                          </span>
                          {activeRoute.driverPhone && (
                            <span className="inline-flex items-center gap-1.5 font-mono">
                              <Phone className="h-3.5 w-3.5 text-[#F37021]" />
                              {activeRoute.driverPhone}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1.5">
                            <Users className="h-3.5 w-3.5 text-[#F37021]" />
                            {activeRoute.studentCount} học sinh đăng ký
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openNotifyModal(false)}
                          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#F37021] px-4 text-xs font-bold text-white transition hover:bg-[#d95f18]"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>Gửi thông báo tuyến</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openNotifyModal(true)}
                          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-red-600 px-4 text-xs font-bold text-white transition hover:bg-red-700"
                        >
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>Thông báo khẩn</span>
                        </button>
                      </div>
                    </div>
                  </div>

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
                              <th className="px-5 py-3.5">MSHS</th>
                              <th className="px-5 py-3.5">Họ tên</th>
                              <th className="px-5 py-3.5">Lớp</th>
                              <th className="px-5 py-3.5">Phụ huynh</th>
                              <th className="px-5 py-3.5">Liên hệ</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-black/5 dark:divide-white/10">
                            {filteredStudents.map((st) => (
                              <tr
                                key={st.id}
                                className="hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
                              >
                                <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-bold text-[#F37021]">
                                  {st.mshs}
                                </td>
                                <td className="whitespace-nowrap px-5 py-3.5 font-semibold text-[#0B0D12] dark:text-white">
                                  {st.fullName}
                                </td>
                                <td className="whitespace-nowrap px-5 py-3.5 text-xs font-semibold">
                                  {st.className}
                                </td>
                                <td className="whitespace-nowrap px-5 py-3.5 text-xs">
                                  {st.parentName}
                                </td>
                                <td className="whitespace-nowrap px-5 py-3.5 text-xs text-black/65 dark:text-white/65">
                                  <div className="font-mono">{st.parentPhone}</div>
                                  {st.parentEmail && (
                                    <div className="text-[11px] opacity-75">
                                      {st.parentEmail}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Route Notification Modal */}
          {notifyModalOpen && activeRoute && (
            <div
              onClick={() => setNotifyModalOpen(false)}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg overflow-hidden rounded-3xl border border-black/10 bg-white shadow-2xl dark:border-white/10 dark:bg-[#161B22]"
              >
                <div className="flex items-center justify-between border-b border-black/10 px-6 py-4 dark:border-white/10">
                  <h3 className="font-display text-lg font-bold text-[#0B0D12] dark:text-white">
                    {notifyUrgent
                      ? `Thông báo khẩn • ${activeRoute.name}`
                      : `Gửi thông báo • ${activeRoute.name}`}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setNotifyModalOpen(false)}
                    className="cursor-pointer rounded-full bg-neutral-200 p-1.5 text-[#0B0D12] hover:bg-neutral-300 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
                    aria-label="Đóng"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <form
                  onSubmit={handleSendRouteNotification}
                  className="space-y-4 p-6"
                >
                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-black/60 dark:text-white/60">
                      Tiêu đề
                    </label>
                    <input
                      type="text"
                      required
                      value={notifySubject}
                      onChange={(e) => setNotifySubject(e.target.value)}
                      className="w-full rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm text-[#0B0D12] outline-none focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117] dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-black/60 dark:text-white/60">
                      Nội dung gửi phụ huynh &amp; cán bộ
                    </label>
                    <textarea
                      rows={4}
                      required
                      value={notifyBody}
                      onChange={(e) => setNotifyBody(e.target.value)}
                      className="w-full rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm text-[#0B0D12] outline-none focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117] dark:text-white"
                    />
                  </div>

                  <div className="flex items-center justify-between border-t border-black/10 pt-4 dark:border-white/10">
                    <span className="text-xs text-black/55 dark:text-white/55">
                      Gửi tới {activeRoute.studentCount} phụ huynh trên tuyến
                    </span>
                    <button
                      type="submit"
                      disabled={sending}
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-white transition disabled:opacity-60 ${
                        notifyUrgent
                          ? 'bg-red-600 hover:bg-red-700'
                          : 'bg-[#F37021] hover:bg-[#d95f18]'
                      }`}
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>{sending ? 'Đang gửi...' : 'Gửi thông báo'}</span>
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

