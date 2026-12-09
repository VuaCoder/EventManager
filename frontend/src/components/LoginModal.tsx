'use client';

import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { Lottie } from 'lottie-react';
import { GoogleOAuthProvider, useGoogleLogin } from '@react-oauth/google';
import { AuthUser } from '@scms/shared';
import { notification } from 'antd';
import { Eye, EyeOff, Lock, Mail, X } from 'lucide-react';

const LOTTIE_URL =
  'https://lottie.host/74497018-1cad-49c3-8a97-ebbed34d5d9a/WlgEjA36BK.json';
const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';

interface LoginModalProps {
  open: boolean;
  onClose: () => void;
  onAuthSuccess: (user: AuthUser) => void;
  notice?: string;
}

function GoogleLoginButton({
  onSuccessToken,
  onErrorMsg,
  disabled,
}: {
  onSuccessToken: (accessToken: string) => Promise<void>;
  onErrorMsg: (msg: string) => void;
  disabled: boolean;
}) {
  const triggerGooglePopup = useGoogleLogin({
    onSuccess: async (tokenResponse) => {
      await onSuccessToken(tokenResponse.access_token);
    },
    onError: () => {
      onErrorMsg('Không thể hoàn tất xác thực với Google. Vui lòng thử lại.');
    },
  });

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => triggerGooglePopup()}
      className="flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-black/15 bg-white py-2.5 text-sm font-semibold text-[#0B0D12] shadow-2xs transition hover:border-black/30 hover:bg-black/[0.02] disabled:opacity-60"
    >
      <GoogleIcon />
      <span>Đăng nhập bằng Google</span>
    </button>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export default function LoginModal({ open, onClose, onAuthSuccess, notice }: LoginModalProps) {
  const [rendered, setRendered] = useState(open);
  const backdropRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleClientId, setGoogleClientId] = useState(GOOGLE_CLIENT_ID);

  const [api, contextHolder] = notification.useNotification();

  useEffect(() => {
    if (!open || googleClientId) return;
    let active = true;
    fetch(`${API_BASE_URL}/auth/google/config`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { clientId?: string | null } | null) => {
        if (active && data?.clientId) {
          setGoogleClientId(data.clientId);
        }
      })
      .catch(() => {
        // Fallback giữ nguyên trạng thái nếu không kết nối được tới máy chủ
      });
    return () => {
      active = false;
    };
  }, [open, googleClientId]);

  useEffect(() => {
    if (open) {
      setRendered(true);
    }
  }, [open]);

  useEffect(() => {
    if (!rendered) return;
    const backdrop = backdropRef.current;
    const dialog = dialogRef.current;
    if (!backdrop || !dialog) return;

    if (open) {
      gsap.fromTo(backdrop, { opacity: 0 }, { opacity: 1, duration: 0.18, ease: 'power2.out' });
      gsap.fromTo(
        dialog,
        { opacity: 0, scale: 0.95, y: 12 },
        { opacity: 1, scale: 1, y: 0, duration: 0.22, ease: 'power3.out' },
      );
    } else {
      gsap.to(backdrop, { opacity: 0, duration: 0.15, ease: 'power2.in' });
      gsap.to(dialog, {
        opacity: 0,
        scale: 0.96,
        y: 10,
        duration: 0.15,
        ease: 'power2.in',
        onComplete: () => setRendered(false),
      });
    }
  }, [open, rendered]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!rendered) {
    return <>{contextHolder}</>;
  }

  const notify = (
    type: 'success' | 'info' | 'warning' | 'error',
    title: string,
    description: string,
  ) => {
    api[type]({
      title,
      description,
      placement: 'topRight',
      duration: 3.5,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!account.trim() || !password.trim()) {
      notify(
        'warning',
        'Thiếu thông tin đăng nhập',
        'Vui lòng nhập đầy đủ tài khoản và mật khẩu trước khi tiếp tục.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: account.trim(), password }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        message?: string | string[];
        user?: AuthUser;
      };

      if (!response.ok || !payload.user) {
        const errorText = Array.isArray(payload.message)
          ? payload.message[0]
          : payload.message || 'Đăng nhập không thành công.';
        notify('error', 'Đăng nhập thất bại', errorText);
        return;
      }

      notify(
        'success',
        'Đăng nhập thành công',
        `Xin chào ${payload.user.fullName} (${payload.user.role}).`,
      );
      onAuthSuccess(payload.user);
      setPassword('');
      onClose();
    } catch {
      notify(
        'error',
        'Không thể kết nối máy chủ',
        'Vui lòng kiểm tra backend API đang chạy ở cổng 4000.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleAccessToken = async (googleAccessToken: string) => {
    setSubmitting(true);
    try {
      const response = await fetch(`${API_BASE_URL}/auth/google/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ accessToken: googleAccessToken }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        message?: string | string[];
        user?: AuthUser;
      };

      if (!response.ok || !payload.user) {
        const errorText = Array.isArray(payload.message)
          ? payload.message[0]
          : payload.message || 'Đăng nhập Google thất bại.';
        notify('error', 'Đăng nhập Google thất bại', errorText);
        return;
      }

      notify(
        'success',
        'Đăng nhập Google thành công',
        `Xin chào ${payload.user.fullName} (${payload.user.role}).`,
      );
      onAuthSuccess(payload.user);
      onClose();
    } catch {
      notify(
        'error',
        'Không thể kết nối máy chủ',
        'Vui lòng kiểm tra backend API đang chạy ở cổng 4000.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const blockClipboard = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    notify(
      'warning',
      'Thao tác bị hạn chế',
      'Vì lý do bảo mật, mật khẩu không được phép sao chép ra bên ngoài.',
    );
  };

  return (
    <>
      {contextHolder}
      <div
        ref={backdropRef}
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4 backdrop-blur-md"
    >
      <div
        ref={dialogRef}
        onClick={(e) => e.stopPropagation()}
        className="relative grid w-full max-w-4xl overflow-hidden rounded-3xl bg-[#FAF9F7] shadow-2xl md:grid-cols-2"
      >
        {/* Nút đóng góc trên phải */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng cửa sổ đăng nhập"
          className="absolute right-4 top-4 z-10 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-black/5 text-[#0B0D12] transition hover:bg-black/10"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Cột trái: Animation Lottie */}
        <div className="hidden flex-col items-center justify-center border-r border-black/5 bg-[#F6F6F4] p-8 md:flex">
          <div className="w-full max-w-[320px]">
            <Lottie src={LOTTIE_URL} speed={2} className="h-72 w-full" autoplay loop />
          </div>
        </div>

        {/* Cột phải: Form đăng nhập Tiếng Việt */}
        <div className="flex flex-col justify-center bg-[#FAF9F7] px-7 py-10 sm:px-10 sm:py-12">
          <div className="mx-auto w-full max-w-sm">
            <h2 className="text-center font-display text-2xl font-bold text-[#0B0D12]">
              Chào mừng trở lại
            </h2>
            {notice && (
              <div className="mt-3 rounded-xl border border-[#F37021]/30 bg-[#F37021]/10 px-3.5 py-2.5 text-center text-xs font-medium text-[#9A3D08]">
                {notice}
              </div>
            )}

            <form onSubmit={handleSubmit} autoComplete="off" className="mt-7 space-y-4">
              <div>
                <label htmlFor="login-account" className="mb-1.5 block text-xs font-semibold text-black/75">
                  Tài khoản
                </label>
                <div className="flex items-center rounded-xl border border-black/15 bg-white px-3.5 py-2.5 focus-within:border-[#F37021]">
                  <Mail className="mr-2.5 h-4 w-4 shrink-0 text-black/40" />
                  <input
                    id="login-account"
                    name="scms_login_user"
                    type="text"
                    autoComplete="off"
                    readOnly
                    onFocus={(e) => e.currentTarget.removeAttribute('readonly')}
                    value={account}
                    onChange={(e) => setAccount(e.target.value)}
                    placeholder="Nhập tài khoản"
                    className="w-full bg-transparent text-sm text-[#0B0D12] outline-none placeholder:text-black/35"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="mb-1.5 block text-xs font-semibold text-black/75">
                  Mật khẩu
                </label>
                <div className="flex items-center rounded-xl border border-black/15 bg-white px-3.5 py-2.5 focus-within:border-[#F37021]">
                  <Lock className="mr-2.5 h-4 w-4 shrink-0 text-black/40" />
                  <input
                    id="login-password"
                    name="scms_login_secret"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    readOnly
                    onFocus={(e) => e.currentTarget.removeAttribute('readonly')}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onCopy={blockClipboard}
                    onCut={blockClipboard}
                    placeholder="Nhập mật khẩu"
                    className="w-full select-none bg-transparent text-sm text-[#0B0D12] outline-none placeholder:text-black/35"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="ml-2 cursor-pointer text-black/45 transition hover:text-[#0B0D12]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <div className="mt-1.5 flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      notify(
                        'info',
                        'Hỗ trợ khôi phục mật khẩu',
                        'Vui lòng liên hệ quản trị viên hệ thống qua eventmanager@fpt.edu.vn.',
                      )
                    }
                    className="cursor-pointer text-xs font-medium text-[#F37021] transition hover:underline"
                  >
                    Quên mật khẩu?
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full cursor-pointer rounded-xl bg-[#2B2A29] py-3 text-sm font-semibold text-white transition hover:bg-[#1A1918] disabled:opacity-60"
              >
                {submitting ? 'Đang xử lý...' : 'Đăng nhập'}
              </button>
            </form>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-black/10" />
              <span className="text-xs text-black/45">Hoặc tiếp tục với</span>
              <div className="h-px flex-1 bg-black/10" />
            </div>

            {googleClientId ? (
              <GoogleOAuthProvider clientId={googleClientId}>
                <GoogleLoginButton
                  disabled={submitting}
                  onSuccessToken={handleGoogleAccessToken}
                  onErrorMsg={(msg) => notify('error', 'Đăng nhập Google thất bại', msg)}
                />
              </GoogleOAuthProvider>
            ) : (
              <button
                type="button"
                onClick={() =>
                  notify(
                    'error',
                    'Đăng nhập Google tạm thời chưa khả dụng',
                    'Cổng đăng nhập Google hiện chưa sẵn sàng. Vui lòng thử lại sau hoặc đăng nhập bằng tài khoản và mật khẩu.',
                  )
                }
                className="flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-black/15 bg-white py-2.5 text-sm font-semibold text-[#0B0D12] shadow-2xs transition hover:border-black/30 hover:bg-black/[0.02]"
              >
                <GoogleIcon />
                <span>Đăng nhập bằng Google</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
    </>
  );
}
