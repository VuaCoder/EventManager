'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { notification } from 'antd';
import {
  AttendanceSessionDetail,
  AttendanceStatusType,
  AttendanceStudentRow,
  AuthUser,
  USER_ROLE_LABELS,
} from '@scms/shared';
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Download,
  FileSpreadsheet,
  Lock,
  Search,
  Send,
  ShieldAlert,
  Unlock,
  UploadCloud,
  X,
} from 'lucide-react';
import LoginModal from '@/components/LoginModal';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

const ALLOWED_ROLES = new Set([
  'SUPER_ADMIN',
  'CLUB_ADMIN',
  'CLUB_TEACHER',
  'HOMEROOM_TEACHER',
]);

function getTodayVnDate(): string {
  return new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
}

function AttendanceTableSkeleton() {
  return (
    <div className="divide-y divide-black/5 px-6 py-2">
      {Array.from({ length: 6 }).map((_, idx) => (
        <div
          key={idx}
          className="flex flex-wrap items-center justify-between gap-4 py-4 animate-pulse"
        >
          <div className="h-4 w-24 rounded-md bg-black/[0.08]" />
          <div className="h-4 w-44 rounded-md bg-black/[0.08]" />
          <div className="h-4 w-16 rounded-md bg-black/[0.06]" />
          <div className="h-8 w-52 rounded-lg bg-black/[0.06]" />
          <div className="h-8 w-44 rounded-xl bg-black/[0.08]" />
        </div>
      ))}
    </div>
  );
}

function AttendancePageSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-black/10 bg-white p-5">
        <div className="flex items-center gap-3">
          <div className="h-9 w-40 rounded-xl bg-black/[0.08]" />
          <div className="h-7 w-56 rounded-full bg-black/[0.06]" />
        </div>
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-36 rounded-xl bg-black/[0.08]" />
          <div className="h-9 w-28 rounded-xl bg-black/[0.08]" />
        </div>
      </div>

      <div className="rounded-3xl border-2 border-dashed border-black/10 bg-white p-8">
        <div className="mx-auto h-12 w-12 rounded-2xl bg-black/[0.07]" />
        <div className="mx-auto mt-3 h-4 w-72 rounded-md bg-black/[0.08]" />
        <div className="mx-auto mt-2 h-3 w-56 rounded-md bg-black/[0.05]" />
      </div>

      <div className="overflow-hidden rounded-3xl border border-black/10 bg-white">
        <div className="flex items-center justify-between border-b border-black/10 px-6 py-4">
          <div className="flex gap-3">
            <div className="h-7 w-24 rounded-lg bg-black/[0.07]" />
            <div className="h-7 w-24 rounded-lg bg-black/[0.07]" />
            <div className="h-7 w-28 rounded-lg bg-black/[0.07]" />
          </div>
          <div className="h-8 w-56 rounded-xl bg-black/[0.07]" />
        </div>
        <AttendanceTableSkeleton />
      </div>
    </div>
  );
}

export default function AttendancePage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);

  const [selectedDate, setSelectedDate] = useState<string>(getTodayVnDate);
  const [session, setSession] = useState<AttendanceSessionDetail | null>(null);
  const [loadingSession, setLoadingSession] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const [unlockReasonInput, setUnlockReasonInput] = useState('');
  const [submittingUnlock, setSubmittingUnlock] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const noteTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const [notifyApi, contextHolder] = notification.useNotification();

  const isAdminRole =
    user?.role === 'SUPER_ADMIN' || user?.role === 'CLUB_ADMIN';
  const hasAttendanceRole = Boolean(user && ALLOWED_ROLES.has(user.role));

  const fetchCurrentUser = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/me`, {
        credentials: 'include',
      });
      if (!res.ok) {
        setUser(null);
        setLoginModalOpen(true);
        return;
      }
      const data = (await res.json()) as { user?: AuthUser };
      if (data.user) {
        setUser(data.user);
      } else {
        setUser(null);
        setLoginModalOpen(true);
      }
    } catch {
      setUser(null);
      setLoginModalOpen(true);
    } finally {
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    fetchCurrentUser();
  }, [fetchCurrentUser]);

  const loadSession = useCallback(
    async (dateStr: string) => {
      if (!hasAttendanceRole) return;
      setLoadingSession(true);
      try {
        const res = await fetch(
          `${API_BASE_URL}/attendance/session?date=${encodeURIComponent(dateStr)}`,
          { credentials: 'include' },
        );
        const data = (await res.json()) as {
          session?: AttendanceSessionDetail;
          message?: string;
        };
        if (!res.ok || !data.session) {
          throw new Error(data.message || 'Không thể tải dữ liệu buổi điểm danh.');
        }
        setSession(data.session);
      } catch (err) {
        notifyApi.error({
          title: 'Không tải được buổi điểm danh',
          description:
            err instanceof Error ? err.message : 'Vui lòng thử lại sau.',
          placement: 'topRight',
        });
      } finally {
        setLoadingSession(false);
      }
    },
    [hasAttendanceRole, notifyApi],
  );

  useEffect(() => {
    if (authChecked && hasAttendanceRole) {
      loadSession(selectedDate);
    }
  }, [authChecked, hasAttendanceRole, selectedDate, loadSession]);

  const handleUploadFile = async (file: File) => {
    if (!session) return;
    if (!session.isEditable) {
      notifyApi.warning({
        title: 'Buổi điểm danh đã khóa',
        description:
          'Buổi điểm danh đã quá 24 giờ. Vui lòng gửi yêu cầu mở khóa tới Quản trị viên.',
        placement: 'topRight',
      });
      return;
    }

    const ext = file.name.toLowerCase().split('.').pop();
    if (ext !== 'csv' && ext !== 'xlsx') {
      notifyApi.error({
        title: 'Định dạng không hỗ trợ',
        description: 'Vui lòng chọn file danh sách học sinh định dạng .csv hoặc .xlsx.',
        placement: 'topRight',
      });
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch(
        `${API_BASE_URL}/attendance/sessions/${session.id}/upload`,
        {
          method: 'POST',
          credentials: 'include',
          body: formData,
        },
      );
      const data = (await res.json()) as {
        session?: AttendanceSessionDetail;
        message?: string;
      };
      if (!res.ok || !data.session) {
        throw new Error(data.message || 'Tải danh sách lên thất bại.');
      }

      setSession(data.session);
      setLastSavedAt(new Date().toLocaleTimeString('vi-VN'));
      notifyApi.success({
        title: 'Nhập danh sách thành công',
        description: data.message || 'Đã cập nhật danh sách học sinh.',
        placement: 'topRight',
      });
    } catch (err) {
      notifyApi.error({
        title: 'Upload danh sách thất bại',
        description:
          err instanceof Error ? err.message : 'Vui lòng kiểm tra lại cấu trúc file.',
        placement: 'topRight',
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const persistRecord = async (
    studentId: string,
    payload: { status?: AttendanceStatusType; teacherNote?: string },
  ) => {
    if (!session || !session.isEditable) return;
    setSavingStudentId(studentId);
    try {
      const res = await fetch(
        `${API_BASE_URL}/attendance/sessions/${session.id}/records/${studentId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(payload),
        },
      );
      const data = (await res.json()) as {
        record?: AttendanceStudentRow;
        message?: string;
      };
      if (!res.ok || !data.record) {
        throw new Error(data.message || 'Lưu điểm danh thất bại.');
      }

      setSession((prev) =>
        prev
          ? {
              ...prev,
              records: prev.records.map((item) =>
                item.studentId === studentId ? data.record! : item,
              ),
            }
          : prev,
      );
      setLastSavedAt(new Date().toLocaleTimeString('vi-VN'));
    } catch (err) {
      notifyApi.error({
        title: 'Chưa lưu được thay đổi',
        description:
          err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
      loadSession(selectedDate);
    } finally {
      setSavingStudentId(null);
    }
  };

  const handleTogglePresence = (row: AttendanceStudentRow, present: boolean) => {
    if (!session?.isEditable) return;
    const nextStatus: AttendanceStatusType = present
      ? 'PRESENT'
      : 'ABSENT_UNEXCUSED';

    setSession((prev) =>
      prev
        ? {
            ...prev,
            records: prev.records.map((item) =>
              item.studentId === row.studentId
                ? { ...item, status: nextStatus }
                : item,
            ),
          }
        : prev,
    );
    persistRecord(row.studentId, { status: nextStatus });
  };

  const handleNoteChange = (studentId: string, value: string) => {
    if (!session?.isEditable) return;

    setSession((prev) =>
      prev
        ? {
            ...prev,
            records: prev.records.map((item) =>
              item.studentId === studentId
                ? { ...item, teacherNote: value }
                : item,
            ),
          }
        : prev,
    );

    if (noteTimersRef.current[studentId]) {
      clearTimeout(noteTimersRef.current[studentId]);
    }
    noteTimersRef.current[studentId] = setTimeout(() => {
      persistRecord(studentId, { teacherNote: value });
    }, 450);
  };

  const handleRequestUnlock = async () => {
    if (!session || unlockReasonInput.trim().length < 5) {
      notifyApi.warning({
        title: 'Thiếu lý do mở khóa',
        description: 'Vui lòng nhập lý do tối thiểu 5 ký tự để gửi Admin.',
        placement: 'topRight',
      });
      return;
    }

    setSubmittingUnlock(true);
    try {
      const res = await fetch(
        `${API_BASE_URL}/attendance/sessions/${session.id}/unlock-request`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ reason: unlockReasonInput.trim() }),
        },
      );
      const data = (await res.json()) as {
        session?: AttendanceSessionDetail;
        message?: string;
      };
      if (!res.ok || !data.session) {
        throw new Error(data.message || 'Gửi yêu cầu thất bại.');
      }
      setSession(data.session);
      setUnlockReasonInput('');
      notifyApi.success({
        title: 'Đã gửi yêu cầu mở khóa',
        description:
          data.message || 'Audit log đã được gửi tới SUPER_ADMIN / CLUB_ADMIN.',
        placement: 'topRight',
      });
    } catch (err) {
      notifyApi.error({
        title: 'Gửi yêu cầu thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setSubmittingUnlock(false);
    }
  };

  const handleAdminUnlock = async (customReason?: string) => {
    if (!session) return;
    const reason = (customReason || unlockReasonInput).trim();
    if (reason.length < 5) {
      notifyApi.warning({
        title: 'Thiếu lý do mở khóa',
        description: 'Vui lòng nhập lý do mở khóa (tối thiểu 5 ký tự) để lưu AuditLog.',
        placement: 'topRight',
      });
      return;
    }

    setSubmittingUnlock(true);
    try {
      const res = await fetch(
        `${API_BASE_URL}/attendance/sessions/${session.id}/unlock`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ reason }),
        },
      );
      const data = (await res.json()) as {
        session?: AttendanceSessionDetail;
        message?: string;
      };
      if (!res.ok || !data.session) {
        throw new Error(data.message || 'Mở khóa thất bại.');
      }
      setSession(data.session);
      setUnlockReasonInput('');
      notifyApi.success({
        title: 'Đã mở khóa buổi điểm danh',
        description:
          data.message || 'Buổi điểm danh đã mở lại thêm 24 giờ.',
        placement: 'topRight',
      });
    } catch (err) {
      notifyApi.error({
        title: 'Mở khóa thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setSubmittingUnlock(false);
    }
  };

  const filteredRecords = useMemo(() => {
    if (!session) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return session.records;
    return session.records.filter(
      (r) =>
        r.mshs.toLowerCase().includes(q) ||
        r.fullName.toLowerCase().includes(q) ||
        r.className.toLowerCase().includes(q),
    );
  }, [session, searchQuery]);

  const stats = useMemo(() => {
    const rows = session?.records || [];
    const presentCount = rows.filter(
      (r) => r.status === 'PRESENT' || r.status === 'LATE',
    ).length;
    return {
      total: rows.length,
      present: presentCount,
      absent: rows.length - presentCount,
    };
  }, [session]);

  return (
    <div className="min-h-screen bg-[#FAF9F7] text-[#0B0D12]">
      {contextHolder}

      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-black/10 bg-[#FAF9F7]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-xl border border-black/10 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B0D12] transition hover:border-black/25"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Trang chủ</span>
            </Link>
            <div>
              <h1 className="font-display text-lg font-extrabold tracking-tight sm:text-xl">
                Điểm Danh Học Sinh
              </h1>
              <p className="text-xs text-black/55">
                {session?.clubName || 'CLB Sự kiện & Ngoại khóa FPT School Huế'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {user ? (
              <div className="flex items-center gap-2.5 rounded-xl border border-black/10 bg-white px-3.5 py-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F37021] text-[11px] font-bold text-white">
                  {user.fullName.charAt(0).toUpperCase()}
                </span>
                <div className="text-left leading-tight">
                  <div className="text-xs font-bold">{user.fullName}</div>
                  <div className="text-[11px] text-[#F37021]">
                    {USER_ROLE_LABELS[user.role]}
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setLoginModalOpen(true)}
                className="cursor-pointer rounded-xl bg-[#0B0D12] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#F37021]"
              >
                Đăng nhập
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        {!authChecked ? (
          <AttendancePageSkeleton />
        ) : !user ? (
          <div className="mx-auto max-w-lg rounded-3xl border border-black/10 bg-white p-10 text-center shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F37021]/10 text-[#F37021]">
              <Lock className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-display text-xl font-bold">
              Yêu cầu đăng nhập
            </h2>
            <p className="mt-2 text-sm text-black/60">
              Vui lòng đăng nhập bằng tài khoản Giáo viên hoặc Quản lý CLB để truy cập bảng điểm danh.
            </p>
            <button
              type="button"
              onClick={() => setLoginModalOpen(true)}
              className="mt-6 cursor-pointer rounded-xl bg-[#0B0D12] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#F37021]"
            >
              Mở cửa sổ đăng nhập
            </button>
          </div>
        ) : !hasAttendanceRole ? (
          <div className="mx-auto max-w-lg rounded-3xl border border-amber-200 bg-amber-50 p-10 text-center">
            <ShieldAlert className="mx-auto h-10 w-10 text-amber-600" />
            <h2 className="mt-3 font-display text-lg font-bold text-amber-950">
              Chưa được cấp quyền điểm danh
            </h2>
            <p className="mt-2 text-sm text-amber-900/80">
              Vai trò hiện tại của bạn là{' '}
              <strong>{USER_ROLE_LABELS[user.role]}</strong>. Chức năng này dành cho Giáo viên CLB, Giáo viên chủ nhiệm và Quản lý CLB.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Toolbar: Date, Lock Status, Template & Export */}
            <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-black/10 bg-white p-5 shadow-2xs">
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 rounded-xl border border-black/15 bg-[#FAF9F7] px-3.5 py-2 text-sm font-semibold">
                  <Calendar className="h-4 w-4 text-[#F37021]" />
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="bg-transparent text-sm outline-none"
                  />
                </label>

                {session && (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold ${
                      session.lockState === 'LOCKED_AFTER_24H'
                        ? 'bg-red-50 text-red-700 border border-red-200'
                        : session.lockState === 'UNLOCKED_BY_ADMIN'
                        ? 'bg-amber-50 text-amber-800 border border-amber-200'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}
                  >
                    {session.lockState === 'LOCKED_AFTER_24H' ? (
                      <>
                        <Lock className="h-3.5 w-3.5" />
                        <span>Đã khóa sau 24h • Chỉ xem (View-only)</span>
                      </>
                    ) : session.lockState === 'UNLOCKED_BY_ADMIN' ? (
                      <>
                        <Unlock className="h-3.5 w-3.5" />
                        <span>Admin đã mở khóa tạm thời</span>
                      </>
                    ) : (
                      <>
                        <Clock className="h-3.5 w-3.5" />
                        <span>Đang mở trong ngày (Khóa lúc 23:59)</span>
                      </>
                    )}
                  </span>
                )}

                {lastSavedAt && (
                  <span className="text-xs font-medium text-emerald-700">
                    • Đã lưu tự động lúc {lastSavedAt}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={`${API_BASE_URL}/attendance/template`}
                  className="inline-flex items-center gap-2 rounded-xl border border-black/15 bg-white px-4 py-2 text-xs font-semibold text-[#0B0D12] transition hover:border-black/30"
                >
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                  <span>Tải file mẫu (.xlsx)</span>
                </a>
                {session && (
                  <a
                    href={`${API_BASE_URL}/attendance/sessions/${session.id}/export`}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0B0D12] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#F37021]"
                  >
                    <Download className="h-4 w-4" />
                    <span>Xuất Excel</span>
                  </a>
                )}
              </div>
            </section>

            {/* Upload Dropzone (.csv / .xlsx) */}
            {session?.isEditable && (
              <section
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleUploadFile(file);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`cursor-pointer rounded-3xl border-2 border-dashed p-8 text-center transition ${
                  dragActive
                    ? 'border-[#F37021] bg-[#F37021]/5'
                    : 'border-black/15 bg-white hover:border-[#F37021]/60'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.xlsx"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleUploadFile(file);
                  }}
                />
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F37021]/10 text-[#F37021]">
                  <UploadCloud className="h-6 w-6" />
                </div>
                <p className="mt-3 font-display text-base font-bold">
                  {uploading
                    ? 'Đang nhập danh sách học sinh...'
                    : 'Kéo thả file (.csv / .xlsx) vào đây hoặc bấm để chọn tệp'}
                </p>
                <p className="mt-1 text-xs text-black/55">
                  Hỗ trợ cột: <strong>MSHS</strong>, <strong>Họ và tên</strong>,{' '}
                  <strong>Lớp</strong>, <strong>Ghi chú</strong> (tùy chọn).
                </p>
              </section>
            )}

            {/* Lock Banner + Unlock Request / Admin Unlock */}
            {session && !session.isEditable && (
              <section className="rounded-3xl border border-red-200 bg-red-50/70 p-6">
                <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                  <div className="max-w-xl">
                    <h2 className="flex items-center gap-2 font-display text-base font-bold text-red-900">
                      <Lock className="h-4 w-4" />
                      <span>Buổi điểm danh đã khóa sau 24 giờ</span>
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-red-900/75">
                      Dữ liệu đang ở chế độ <strong>Chỉ xem (View-only)</strong>. Nếu cần chỉnh sửa lại, vui lòng gửi yêu cầu kèm lý do để <strong>SUPER_ADMIN</strong> hoặc <strong>CLUB_ADMIN</strong> xem xét mở khóa (ghi nhận vào AuditLog).
                    </p>
                  </div>

                  <div className="flex w-full max-w-lg flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      value={unlockReasonInput}
                      onChange={(e) => setUnlockReasonInput(e.target.value)}
                      placeholder="Nhập lý do cần mở khóa điểm danh..."
                      className="flex-1 rounded-xl border border-red-200 bg-white px-3.5 py-2.5 text-xs outline-none focus:border-[#F37021]"
                    />
                    {isAdminRole ? (
                      <button
                        type="button"
                        disabled={submittingUnlock}
                        onClick={() => handleAdminUnlock()}
                        className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#0B0D12] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#F37021] disabled:opacity-60"
                      >
                        <Unlock className="h-3.5 w-3.5" />
                        <span>Mở khóa ngay</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={submittingUnlock}
                        onClick={handleRequestUnlock}
                        className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#F37021] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#d95d12] disabled:opacity-60"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>Gửi yêu cầu mở khóa</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Danh sách AuditLog yêu cầu mở khóa cho Admin */}
                {session.unlockRequests.length > 0 && (
                  <div className="mt-5 border-t border-red-200/80 pt-4">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-red-900/80">
                      Lịch sử yêu cầu mở khóa ({session.unlockRequests.length})
                    </h3>
                    <div className="mt-2.5 space-y-2">
                      {session.unlockRequests.map((req) => (
                        <div
                          key={req.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200/70 bg-white px-4 py-2.5 text-xs"
                        >
                          <div>
                            <span className="font-bold">{req.requestedByName}</span>{' '}
                            <span className="text-black/50">({req.requestedByEmail})</span>
                            <span className="mx-2 text-black/30">•</span>
                            <span className="text-black/80">{req.reason}</span>
                          </div>
                          {isAdminRole && (
                            <button
                              type="button"
                              onClick={() =>
                                handleAdminUnlock(`Duyệt yêu cầu của ${req.requestedByName}: ${req.reason}`)
                              }
                              className="cursor-pointer rounded-lg bg-[#0B0D12] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#F37021]"
                            >
                              Duyệt & Mở khóa
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* Attendance Table */}
            <section className="overflow-hidden rounded-3xl border border-black/10 bg-white shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-black/10 px-6 py-4">
                <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                  <span className="rounded-lg bg-black/5 px-3 py-1.5">
                    Tổng số: <strong>{stats.total}</strong>
                  </span>
                  <span className="rounded-lg bg-emerald-50 px-3 py-1.5 text-emerald-700">
                    Có mặt: <strong>{stats.present}</strong>
                  </span>
                  <span className="rounded-lg bg-red-50 px-3 py-1.5 text-red-700">
                    Không có mặt: <strong>{stats.absent}</strong>
                  </span>
                </div>

                <div className="flex items-center rounded-xl border border-black/15 bg-[#FAF9F7] px-3 py-2">
                  <Search className="mr-2 h-3.5 w-3.5 text-black/40" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm MSHS, họ tên hoặc lớp..."
                    className="w-56 bg-transparent text-xs outline-none"
                  />
                </div>
              </div>

              {loadingSession ? (
                <AttendanceTableSkeleton />
              ) : filteredRecords.length === 0 ? (
                <div className="p-12 text-center text-sm text-black/55">
                  Chưa có học sinh nào trong buổi điểm danh ngày {selectedDate}. Hãy tải lên file .csv hoặc .xlsx ở trên.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-black/10 bg-[#FAF9F7] text-xs font-bold uppercase tracking-wider text-black/60">
                        <th className="px-6 py-3.5">MSHS</th>
                        <th className="px-6 py-3.5">Họ và tên</th>
                        <th className="px-6 py-3.5">Lớp</th>
                        <th className="px-6 py-3.5">Ghi chú</th>
                        <th className="px-6 py-3.5 text-right">Có mặt / Không có mặt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/5">
                      {filteredRecords.map((row) => {
                        const isPresent =
                          row.status === 'PRESENT' || row.status === 'LATE';
                        return (
                          <tr
                            key={row.studentId}
                            className="transition hover:bg-black/[0.015]"
                          >
                            <td className="whitespace-nowrap px-6 py-4 font-mono text-xs font-bold text-[#0B0D12]">
                              {row.mshs}
                            </td>
                            <td className="whitespace-nowrap px-6 py-4 font-semibold">
                              {row.fullName}
                            </td>
                            <td className="whitespace-nowrap px-6 py-4 text-xs font-medium text-black/70">
                              {row.className}
                            </td>
                            <td className="min-w-[220px] px-6 py-3">
                              <input
                                type="text"
                                disabled={!session?.isEditable}
                                value={row.teacherNote || ''}
                                onChange={(e) =>
                                  handleNoteChange(row.studentId, e.target.value)
                                }
                                placeholder={
                                  session?.isEditable
                                    ? 'Nhập ghi chú...'
                                    : 'Không có ghi chú'
                                }
                                className="w-full rounded-lg border border-black/10 bg-[#FAF9F7] px-3 py-1.5 text-xs outline-none focus:border-[#F37021] disabled:cursor-not-allowed disabled:opacity-70"
                              />
                            </td>
                            <td className="whitespace-nowrap px-6 py-3 text-right">
                              <div className="inline-flex items-center gap-1.5 rounded-xl border border-black/10 bg-[#FAF9F7] p-1">
                                <button
                                  type="button"
                                  disabled={!session?.isEditable}
                                  onClick={() => handleTogglePresence(row, true)}
                                  className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed ${
                                    isPresent
                                      ? 'bg-emerald-600 text-white shadow-2xs'
                                      : 'text-black/60 hover:text-black'
                                  }`}
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Có mặt</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={!session?.isEditable}
                                  onClick={() => handleTogglePresence(row, false)}
                                  className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed ${
                                    !isPresent
                                      ? 'bg-red-600 text-white shadow-2xs'
                                      : 'text-black/60 hover:text-black'
                                  }`}
                                >
                                  <X className="h-3.5 w-3.5" />
                                  <span>Không có mặt</span>
                                </button>
                              </div>
                              {savingStudentId === row.studentId && (
                                <span className="ml-2 text-[11px] text-black/45">
                                  Đang lưu...
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      <LoginModal
        open={loginModalOpen}
        notice="Vui lòng đăng nhập để sử dụng chức năng Điểm danh."
        onClose={() => setLoginModalOpen(false)}
        onAuthSuccess={(loggedUser) => {
          setUser(loggedUser);
          setLoginModalOpen(false);
        }}
      />
    </div>
  );
}

