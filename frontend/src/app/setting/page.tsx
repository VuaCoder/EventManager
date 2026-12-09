'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AuthUser, USER_ROLE_LABELS } from '@scms/shared';
import { notification } from 'antd';
import { ArrowLeft, LogOut, Save, ShieldCheck, User as UserIcon } from 'lucide-react';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

export default function SettingPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [fullName, setFullName] = useState('');
  const [homeroomClass, setHomeroomClass] = useState('');

  const [notifyApi, contextHolder] = notification.useNotification();

  useEffect(() => {
    let active = true;
    const fetchProfile = async () => {
      try {
        let res = await fetch(`${API_BASE_URL}/auth/me`, { credentials: 'include' });
        if (res.status === 401) {
          const refreshRes = await fetch(`${API_BASE_URL}/auth/refresh`, {
            method: 'POST',
            credentials: 'include',
          });
          if (refreshRes.ok) {
            res = await fetch(`${API_BASE_URL}/auth/me`, { credentials: 'include' });
          }
        }

        if (!res.ok) {
          router.replace('/');
          return;
        }

        const data = (await res.json()) as { user?: AuthUser };
        if (active && data.user) {
          setUser(data.user);
          setFullName(data.user.fullName);
        }
      } catch {
        router.replace('/');
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchProfile();
    return () => {
      active = false;
    };
  }, [router]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || fullName.trim().length < 2) {
      notifyApi.warning({
        title: 'Họ tên không hợp lệ',
        description: 'Vui lòng nhập họ tên ít nhất 2 ký tự.',
        placement: 'topRight',
      });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`${API_BASE_URL}/auth/me`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          fullName: fullName.trim(),
          ...(homeroomClass.trim() ? { homeroomClass: homeroomClass.trim() } : {}),
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        message?: string | string[];
        user?: AuthUser;
      };

      if (!res.ok || !payload.user) {
        const msg = Array.isArray(payload.message)
          ? payload.message[0]
          : payload.message || 'Không thể cập nhật thông tin.';
        notifyApi.error({
          title: 'Cập nhật thất bại',
          description: msg,
          placement: 'topRight',
        });
        return;
      }

      setUser(payload.user);
      setFullName(payload.user.fullName);
      notifyApi.success({
        title: 'Đã lưu thay đổi',
        description: 'Thông tin cá nhân của bạn đã được cập nhật.',
        placement: 'topRight',
      });
    } catch {
      notifyApi.error({
        title: 'Lỗi kết nối',
        description: 'Không thể kết nối máy chủ backend.',
        placement: 'topRight',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch(`${API_BASE_URL}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
    } catch {
      // Ignore network error on logout
    }
    setUser(null);
    router.replace('/');
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF9F7] text-sm font-medium text-black/60">
        Đang tải thông tin tài khoản...
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <main className="min-h-screen bg-[#FAF9F7] px-4 py-10 text-[#0B0D12] sm:px-8">
      {contextHolder}
      <div className="mx-auto max-w-3xl">
        <div className="mb-8 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl border border-black/10 bg-white px-4 py-2 text-sm font-semibold text-[#0B0D12] transition hover:bg-black/5"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay lại trang chủ</span>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-100"
          >
            <LogOut className="h-4 w-4" />
            <span>Đăng xuất</span>
          </button>
        </div>

        <div className="overflow-hidden rounded-3xl border border-black/10 bg-white shadow-sm">
          <div className="flex flex-col items-start gap-5 border-b border-black/10 bg-[#0B0D12] px-6 py-8 text-white sm:flex-row sm:items-center sm:px-8">
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.fullName}
                referrerPolicy="no-referrer"
                className="h-16 w-16 rounded-full object-cover"
              />
            ) : (
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#F37021] text-2xl font-bold text-white">
                {user.fullName.charAt(0).toUpperCase()}
              </span>
            )}

            <div>
              <h1 className="font-display text-2xl font-bold">{user.fullName}</h1>
              <p className="mt-0.5 text-sm text-white/70">{user.email}</p>
              <span className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-[#FDE047]">
                <ShieldCheck className="h-3.5 w-3.5" />
                {USER_ROLE_LABELS[user.role] || user.role}
              </span>
            </div>
          </div>

          <form onSubmit={handleSave} className="space-y-6 p-6 sm:p-8">
            <div>
              <h2 className="flex items-center gap-2 font-display text-lg font-bold text-[#0B0D12]">
                <UserIcon className="h-5 w-5 text-[#F37021]" />
                <span>Thông tin cá nhân</span>
              </h2>
              <p className="mt-1 text-xs text-black/55">
                Xem và cập nhật thông tin hiển thị của bạn trên hệ thống EventManager.
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="setting-email" className="mb-1.5 block text-xs font-semibold text-black/70">
                  Email tài khoản
                </label>
                <input
                  id="setting-email"
                  type="text"
                  value={user.email}
                  disabled
                  className="w-full rounded-xl border border-black/10 bg-black/[0.03] px-4 py-2.5 text-sm text-black/60 outline-none"
                />
              </div>

              <div>
                <label htmlFor="setting-role" className="mb-1.5 block text-xs font-semibold text-black/70">
                  Vai trò hệ thống
                </label>
                <input
                  id="setting-role"
                  type="text"
                  value={USER_ROLE_LABELS[user.role] || user.role}
                  disabled
                  className="w-full rounded-xl border border-black/10 bg-black/[0.03] px-4 py-2.5 text-sm text-black/60 outline-none"
                />
              </div>

              <div>
                <label htmlFor="setting-fullname" className="mb-1.5 block text-xs font-semibold text-black/75">
                  Họ và tên
                </label>
                <input
                  id="setting-fullname"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nhập họ và tên"
                  className="w-full rounded-xl border border-black/15 bg-white px-4 py-2.5 text-sm text-[#0B0D12] outline-none focus:border-[#F37021]"
                />
              </div>

              <div>
                <label htmlFor="setting-class" className="mb-1.5 block text-xs font-semibold text-black/75">
                  Lớp phụ trách (nếu là giáo viên chủ nhiệm)
                </label>
                <input
                  id="setting-class"
                  type="text"
                  value={homeroomClass}
                  onChange={(e) => setHomeroomClass(e.target.value)}
                  placeholder="Ví dụ: 6A1"
                  className="w-full rounded-xl border border-black/15 bg-white px-4 py-2.5 text-sm text-[#0B0D12] outline-none focus:border-[#F37021]"
                />
              </div>
            </div>

            <div className="flex justify-end border-t border-black/10 pt-5">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#0B0D12] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#F37021] disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                <span>{saving ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </main>
  );
}

