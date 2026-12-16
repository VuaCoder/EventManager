'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AuthUser,
  InAppNotificationItem,
  NotificationsListResponse,
  USER_ROLE_LABELS,
  UserRole,
} from '@scms/shared';
import { Bell, CheckCheck, ChevronLeft, MailOpen, Plus, Send, X } from 'lucide-react';
import { io } from 'socket.io-client';
import { API_BASE_URL, fetchWithAuth, refreshAuthSession } from '@/lib/api';
import { useNotify } from '@/lib/useNotify';

const ALLOWED_NOTIFICATION_ROLES: { role: UserRole; label: string }[] = [
  { role: UserRole.HOMEROOM_TEACHER, label: 'GVCN' },
  { role: UserRole.TRANSPORT_STAFF, label: 'PCN' },
  { role: UserRole.MEDIA_STAFF, label: 'GVBT' },
  { role: UserRole.CLUB_TEACHER, label: 'GV CLB' },
  { role: UserRole.CLUB_ADMIN, label: 'Chủ nhiệm CLB' },
  { role: UserRole.SUPER_ADMIN, label: 'Admin sản phẩm' },
];

function formatTimeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Vừa xong';
  if (mins < 60) return `${mins} phút trước`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} giờ trước`;
  return new Date(iso).toLocaleDateString('vi-VN');
}

export default function NotificationBell({
  currentUser,
  popoverPosition = 'bottom-right',
}: {
  currentUser: AuthUser;
  popoverPosition?: 'bottom-right' | 'top-right';
}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<InAppNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [selectedItem, setSelectedItem] =
    useState<InAppNotificationItem | null>(null);

  // Send modal (only for CLUB_ADMIN / SUPER_ADMIN)
  const [sendModalOpen, setSendModalOpen] = useState(false);
  const [targetRoles, setTargetRoles] = useState<UserRole[]>([
    UserRole.HOMEROOM_TEACHER,
    UserRole.CLUB_TEACHER,
  ]);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const [notifyApi, contextHolder] = useNotify();

  const canSend =
    currentUser.role === UserRole.CLUB_ADMIN ||
    currentUser.role === UserRole.SUPER_ADMIN;

  const loadNotifications = useCallback(async () => {
    try {
      const res = await fetchWithAuth('/notifications');
      if (!res.ok) return;
      const data = (await res.json()) as NotificationsListResponse;
      setItems(data.items || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // Ignore network hiccup
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  // Real-time Socket.IO notifications
  useEffect(() => {
    const wsBase = API_BASE_URL.replace(/\/api\/?$/, '');
    const socket = io(`${wsBase}/notifications`, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 3000,
    });

    socket.on('notification:new', (incoming: InAppNotificationItem) => {
      setItems((prev) => {
        if (prev.some((x) => x.id === incoming.id)) return prev;
        return [incoming, ...prev];
      });
      setUnreadCount((prev) => prev + 1);
      notifyApi.info({
        title: incoming.title,
        description: `${incoming.senderName}: ${incoming.message}`,
        placement: 'topRight',
        duration: 4,
      });
    });

    socket.on('connect_error', async () => {
      await refreshAuthSession();
    });

    return () => {
      socket.disconnect();
    };
  }, [currentUser.id, notifyApi]);

  // Close popover when clicking outside
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleOpenItem = async (item: InAppNotificationItem) => {
    setSelectedItem(item);
    if (item.isRead) return;

    setItems((prev) =>
      prev.map((x) => (x.id === item.id ? { ...x, isRead: true } : x)),
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));

    try {
      await fetchWithAuth(`/notifications/${item.id}/read`, {
        method: 'PATCH',
      });
    } catch {
      // Ignore
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;
    setItems((prev) => prev.map((x) => ({ ...x, isRead: true })));
    setUnreadCount(0);
    try {
      await fetchWithAuth('/notifications/read-all', { method: 'PATCH' });
    } catch {
      // Ignore
    }
  };

  const toggleRole = (role: UserRole) => {
    setTargetRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role],
    );
  };

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (targetRoles.length === 0) {
      notifyApi.warning({
        title: 'Chưa chọn người nhận',
        description: 'Vui lòng chọn ít nhất 1 vai trò.',
        placement: 'topRight',
      });
      return;
    }

    setSending(true);
    try {
      const res = await fetchWithAuth('/notifications/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetRoles,
          title: title.trim(),
          message: message.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        sentCount?: number;
        message?: string;
      };
      if (!res.ok) {
        throw new Error(data.message || 'Không thể gửi thông báo.');
      }

      notifyApi.success({
        title: 'Đã gửi thông báo',
        description: `Đã gửi tới ${data.sentCount ?? 0} tài khoản.`,
        placement: 'topRight',
      });
      setTitle('');
      setMessage('');
      setSendModalOpen(false);
    } catch (err) {
      notifyApi.error({
        title: 'Gửi thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      {contextHolder}

      <button
        type="button"
        onClick={() => {
          setOpen((prev) => !prev);
          setSelectedItem(null);
        }}
        aria-label="Thông báo"
        className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#FAF9F7] text-[#0B0D12] transition hover:text-[#F37021] dark:bg-white/10 dark:text-white dark:hover:text-[#F37021]"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#F37021] px-1 text-[10px] font-bold leading-none text-white shadow-xs">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className={`absolute z-50 w-80 overflow-hidden rounded-2xl border border-black/10 bg-white text-[#0B0D12] shadow-2xl dark:border-white/10 dark:bg-[#161B22] dark:text-white sm:w-96 ${
            popoverPosition === 'top-right'
              ? 'bottom-full left-0 mb-2.5'
              : 'right-0 top-full mt-2.5'
          }`}
        >
          {selectedItem ? (
            /* Notification Detail View */
            <div>
              <div className="flex items-center justify-between border-b border-black/10 px-4 py-3 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setSelectedItem(null)}
                  className="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-[#0B0D12] hover:text-[#F37021] dark:text-white"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Quay lại</span>
                </button>
                <span className="text-[11px] text-black/45 dark:text-white/45">
                  {formatTimeAgo(selectedItem.createdAt)}
                </span>
              </div>

              <div className="space-y-3 p-4">
                <h4 className="font-display text-sm font-bold text-[#0B0D12] dark:text-white">
                  {selectedItem.title}
                </h4>
                <p className="whitespace-pre-line text-xs leading-relaxed text-black/75 dark:text-white/75">
                  {selectedItem.message}
                </p>
                <div className="border-t border-black/10 pt-2.5 text-[11px] text-black/55 dark:border-white/10 dark:text-white/55">
                  Gửi bởi:{' '}
                  <strong className="text-[#0B0D12] dark:text-white">
                    {selectedItem.senderName}
                  </strong>{' '}
                  ({USER_ROLE_LABELS[selectedItem.senderRole] || selectedItem.senderRole})
                </div>
              </div>
            </div>
          ) : (
            /* Notification List View */
            <div>
              <div className="flex items-center justify-between border-b border-black/10 px-4 py-3 dark:border-white/10">
                <span className="font-display text-sm font-bold">Thông báo</span>
                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      title="Đánh dấu đã đọc tất cả"
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-black/60 transition hover:bg-black/5 hover:text-[#0B0D12] dark:text-white/60 dark:hover:bg-white/10 dark:hover:text-white"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      <span>Đọc tất cả</span>
                    </button>
                  )}
                  {canSend && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        setSendModalOpen(true);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#F37021] px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-[#d95f18]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Gửi</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="max-h-80 divide-y divide-black/5 overflow-y-auto dark:divide-white/10">
                {items.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
                    <MailOpen className="h-8 w-8 text-black/25 dark:text-white/25" />
                    <p className="mt-2.5 text-xs font-medium text-black/50 dark:text-white/50">
                      Chưa có thông báo nào
                    </p>
                  </div>
                ) : (
                  items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleOpenItem(item)}
                      className={`flex w-full cursor-pointer items-start gap-2.5 px-4 py-3 text-left transition hover:bg-black/[0.03] dark:hover:bg-white/[0.04] ${
                        !item.isRead
                          ? 'bg-orange-50/45 dark:bg-[#F37021]/10'
                          : 'bg-white dark:bg-[#161B22]'
                      }`}
                    >
                      <span
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                          !item.isRead ? 'bg-[#F37021]' : 'bg-transparent'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-bold text-[#0B0D12] dark:text-white">
                            {item.title}
                          </span>
                          <span className="shrink-0 text-[10px] text-black/45 dark:text-white/45">
                            {formatTimeAgo(item.createdAt)}
                          </span>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-black/65 dark:text-white/65">
                          {item.message}
                        </p>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Send Notification Modal (CLUB_ADMIN / SUPER_ADMIN) */}
      {sendModalOpen && (
        <div
          onClick={() => setSendModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-3xl border border-black/10 bg-white text-[#0B0D12] shadow-2xl dark:border-white/10 dark:bg-[#161B22] dark:text-white"
          >
            <div className="flex items-center justify-between border-b border-black/10 px-6 py-4 dark:border-white/10">
              <h3 className="font-display text-lg font-bold text-[#0B0D12] dark:text-white">
                Gửi thông báo
              </h3>
              <button
                type="button"
                onClick={() => setSendModalOpen(false)}
                aria-label="Đóng"
                className="cursor-pointer rounded-full bg-neutral-200 p-1.5 text-[#0B0D12] transition hover:bg-neutral-300 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSendNotification} className="space-y-4 p-6">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-black/60 dark:text-white/60">
                    Người nhận
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setTargetRoles(
                        targetRoles.length === ALLOWED_NOTIFICATION_ROLES.length
                          ? []
                          : ALLOWED_NOTIFICATION_ROLES.map((r) => r.role),
                      )
                    }
                    className="cursor-pointer text-[11px] font-semibold text-[#F37021] hover:underline"
                  >
                    {targetRoles.length === ALLOWED_NOTIFICATION_ROLES.length
                      ? 'Bỏ chọn tất cả'
                      : 'Chọn tất cả'}
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {ALLOWED_NOTIFICATION_ROLES.map((opt) => {
                    const selected = targetRoles.includes(opt.role);
                    return (
                      <button
                        key={opt.role}
                        type="button"
                        onClick={() => toggleRole(opt.role)}
                        className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                          selected
                            ? 'border-[#F37021] bg-[#F37021] text-white'
                            : 'border-black/15 bg-[#FAF9F7] text-[#0B0D12] hover:border-black/30 dark:border-white/15 dark:bg-[#0E1117] dark:text-white dark:hover:border-white/30'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-black/60 dark:text-white/60">
                  Tiêu đề
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={160}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Nhập tiêu đề thông báo..."
                  className="w-full rounded-xl border border-black/15 bg-[#FAF9F7] px-3.5 py-2 text-sm text-[#0B0D12] placeholder:text-black/40 outline-none focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117] dark:text-white dark:placeholder:text-white/35"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-black/60 dark:text-white/60">
                  Nội dung
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={2}
                  maxLength={1500}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Nhập nội dung chi tiết..."
                  className="w-full rounded-xl border border-black/15 bg-[#FAF9F7] px-3.5 py-2 text-sm text-[#0B0D12] placeholder:text-black/40 outline-none focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117] dark:text-white dark:placeholder:text-white/35"
                />
              </div>

              <div className="flex justify-end border-t border-black/10 pt-4 dark:border-white/10">
                <button
                  type="submit"
                  disabled={sending}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#F37021] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#d95f18] disabled:opacity-60"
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
  );
}

