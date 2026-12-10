'use client';

import { useEffect, useRef, useState } from 'react';
import { AuthUser, USER_ROLE_LABELS } from '@scms/shared';
import { notification } from 'antd';
import { Camera, KeyRound, Loader2, Save } from 'lucide-react';
import DashboardShell from '@/components/DashboardShell';
import { fetchWithAuth } from '@/lib/api';

function SettingContent({ initialUser }: { initialUser: AuthUser }) {
  const [user, setUser] = useState<AuthUser>(initialUser);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [fullName, setFullName] = useState(initialUser.fullName);
  const [homeroomClass, setHomeroomClass] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [notifyApi, contextHolder] = notification.useNotification();

  useEffect(() => {
    setUser(initialUser);
    setFullName(initialUser.fullName);
  }, [initialUser]);

  const handleAvatarChange = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      notifyApi.warning({
        title: 'Tệp không hợp lệ',
        description: 'Vui lòng chọn tệp hình ảnh (JPG, PNG, WEBP).',
        placement: 'topRight',
      });
      return;
    }

    setUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetchWithAuth('/auth/me/avatar', {
        method: 'POST',
        body: formData,
      });
      const payload = (await res.json().catch(() => ({}))) as {
        user?: AuthUser;
        message?: string;
      };

      if (!res.ok || !payload.user) {
        throw new Error(payload.message || 'Không thể tải ảnh lên.');
      }

      setUser(payload.user);
      notifyApi.success({
        title: 'Đã cập nhật ảnh đại diện',
        placement: 'topRight',
      });
    } catch (err) {
      notifyApi.error({
        title: 'Tải ảnh thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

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
      const res = await fetchWithAuth('/auth/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          ...(homeroomClass.trim()
            ? { homeroomClass: homeroomClass.trim() }
            : {}),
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
        placement: 'topRight',
      });
    } catch {
      notifyApi.error({
        title: 'Lỗi kết nối',
        description: 'Không thể kết nối máy chủ.',
        placement: 'topRight',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      notifyApi.warning({
        title: 'Mật khẩu quá ngắn',
        description: 'Mật khẩu mới phải có ít nhất 6 ký tự.',
        placement: 'topRight',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      notifyApi.warning({
        title: 'Mật khẩu không khớp',
        description: 'Xác nhận mật khẩu mới không trùng khớp.',
        placement: 'topRight',
      });
      return;
    }

    setSavingPassword(true);
    try {
      const res = await fetchWithAuth('/auth/me/password', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(currentPassword ? { currentPassword } : {}),
          newPassword,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        message?: string | string[];
      };
      if (!res.ok) {
        const msg = Array.isArray(payload.message)
          ? payload.message[0]
          : payload.message || 'Không thể đổi mật khẩu.';
        throw new Error(msg);
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      notifyApi.success({
        title: 'Đã đổi mật khẩu thành công',
        placement: 'topRight',
      });
    } catch (err) {
      notifyApi.error({
        title: 'Đổi mật khẩu thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {contextHolder}

      <h1 className="font-display text-2xl font-extrabold tracking-tight">
        Thông Tin Cá Nhân
      </h1>

      <section className="rounded-2xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#161B22]">
        <div className="flex flex-wrap items-center gap-5 border-b border-black/8 px-6 py-6 dark:border-white/10 sm:px-8">
          <div className="relative">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleAvatarChange(file);
              }}
            />
            <button
              type="button"
              disabled={uploadingAvatar}
              onClick={() => fileInputRef.current?.click()}
              aria-label="Đổi ảnh đại diện"
              title="Đổi ảnh đại diện"
              className="group relative block h-20 w-20 cursor-pointer overflow-hidden rounded-2xl border border-black/10 bg-[#FAF9F7] transition hover:border-[#F37021] disabled:cursor-wait dark:border-white/10 dark:bg-[#0E1117]"
            >
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.fullName}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-2xl font-bold text-[#F37021]">
                  {user.fullName.charAt(0).toUpperCase()}
                </span>
              )}

              <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100">
                {uploadingAvatar ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Camera className="h-5 w-5" />
                )}
              </span>
            </button>
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-xl font-bold tracking-tight">
              {user.fullName}
            </h2>
            <p className="mt-0.5 truncate text-sm text-black/55 dark:text-white/55">
              {user.email}
            </p>
            <span className="mt-2 inline-block rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-semibold text-[#F37021] dark:bg-[#F37021]/15">
              {USER_ROLE_LABELS[user.role] || user.role}
            </span>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-6 px-6 py-6 sm:px-8">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="setting-email"
                className="mb-1.5 block text-xs font-semibold text-black/65 dark:text-white/65"
              >
                Email tài khoản
              </label>
              <input
                id="setting-email"
                type="text"
                value={user.email}
                disabled
                className="w-full rounded-xl border border-black/10 bg-[#FAF9F7] px-3.5 py-2.5 text-sm text-black/55 outline-none dark:border-white/10 dark:bg-[#0E1117] dark:text-white/50"
              />
            </div>

            <div>
              <label
                htmlFor="setting-role"
                className="mb-1.5 block text-xs font-semibold text-black/65 dark:text-white/65"
              >
                Vai trò
              </label>
              <input
                id="setting-role"
                type="text"
                value={USER_ROLE_LABELS[user.role] || user.role}
                disabled
                className="w-full rounded-xl border border-black/10 bg-[#FAF9F7] px-3.5 py-2.5 text-sm text-black/55 outline-none dark:border-white/10 dark:bg-[#0E1117] dark:text-white/50"
              />
            </div>

            <div>
              <label
                htmlFor="setting-fullname"
                className="mb-1.5 block text-xs font-semibold text-black/75 dark:text-white/80"
              >
                Họ và tên
              </label>
              <input
                id="setting-fullname"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nhập họ và tên"
                className="w-full rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117]"
              />
            </div>

            <div>
              <label
                htmlFor="setting-class"
                className="mb-1.5 block text-xs font-semibold text-black/75 dark:text-white/80"
              >
                Lớp phụ trách
              </label>
              <input
                id="setting-class"
                type="text"
                value={homeroomClass}
                onChange={(e) => setHomeroomClass(e.target.value)}
                placeholder="Ví dụ: 6A1"
                className="w-full rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117]"
              />
            </div>
          </div>

          <div className="flex justify-end border-t border-black/8 pt-5 dark:border-white/10">
            <button
              type="submit"
              disabled={saving}
              aria-label="Lưu thay đổi"
              title="Lưu thay đổi"
              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-[#0B0D12] text-white transition hover:bg-[#F37021] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#F37021] dark:hover:bg-[#d95f18]"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#161B22]">
        <form
          onSubmit={handleChangePassword}
          className="space-y-5 px-6 py-6 sm:px-8"
        >
          <div className="flex items-center gap-2 text-sm font-bold">
            <KeyRound className="h-4 w-4 text-[#F37021]" />
            <span>Đổi mật khẩu</span>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="setting-curr-pw"
                className="mb-1.5 block text-xs font-semibold text-black/75 dark:text-white/80"
              >
                Mật khẩu hiện tại
              </label>
              <input
                id="setting-curr-pw"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117]"
              />
            </div>

            <div>
              <label
                htmlFor="setting-new-pw"
                className="mb-1.5 block text-xs font-semibold text-black/75 dark:text-white/80"
              >
                Mật khẩu mới
              </label>
              <input
                id="setting-new-pw"
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Tối thiểu 6 ký tự"
                className="w-full rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117]"
              />
            </div>

            <div>
              <label
                htmlFor="setting-confirm-pw"
                className="mb-1.5 block text-xs font-semibold text-black/75 dark:text-white/80"
              >
                Xác nhận mật khẩu
              </label>
              <input
                id="setting-confirm-pw"
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu mới"
                className="w-full rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117]"
              />
            </div>
          </div>

          <div className="flex justify-end border-t border-black/8 pt-5 dark:border-white/10">
            <button
              type="submit"
              disabled={savingPassword}
              aria-label="Lưu mật khẩu"
              title="Lưu mật khẩu"
              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-[#0B0D12] text-white transition hover:bg-[#F37021] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#F37021] dark:hover:bg-[#d95f18]"
            >
              {savingPassword ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export default function SettingPage() {
  return (
    <DashboardShell hideHeader>
      {(user) => <SettingContent initialUser={user} />}
    </DashboardShell>
  );
}
