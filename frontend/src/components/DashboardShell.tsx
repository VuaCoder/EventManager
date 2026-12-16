'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AuthUser, UserRole } from '@scms/shared';
import {
  BarChart3,
  Bus,
  CalendarCheck2,
  CalendarRange,
  CalendarX2,
  Layers,
  LayoutDashboard,
  Loader2,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldAlert,
  Sun,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import NotificationBell from '@/components/NotificationBell';
import { API_BASE_URL, fetchWithAuth } from '@/lib/api';

interface NavItem {
  href: string;
  label: string;
  group: string;
  keywords: string;
  icon: React.ReactNode;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    href: '/dashboard',
    label: 'Tổng quan',
    group: 'Tổng quan',
    keywords: 'tong quan dashboard home',
    icon: <LayoutDashboard className="h-4 w-4 shrink-0" />,
    roles: [
      UserRole.SUPER_ADMIN,
      UserRole.CLUB_ADMIN,
      UserRole.CLUB_TEACHER,
      UserRole.HOMEROOM_TEACHER,
      UserRole.TRANSPORT_STAFF,
      UserRole.MEDIA_STAFF,
    ],
  },
  {
    href: '/clubs',
    label: 'Danh sách CLB',
    group: 'Câu lạc bộ & Lịch',
    keywords: 'danh sach clb cau lac bo chi tiet hoc sinh thong ke',
    icon: <Layers className="h-4 w-4 shrink-0" />,
    roles: [
      UserRole.SUPER_ADMIN,
      UserRole.CLUB_ADMIN,
      UserRole.CLUB_TEACHER,
      UserRole.HOMEROOM_TEACHER,
      UserRole.MEDIA_STAFF,
    ],
  },
  {
    href: '/schedule',
    label: 'Lịch trình & Điểm danh',
    group: 'Câu lạc bộ & Lịch',
    keywords: 'lich trinh calendar thoi khoa bieu diem danh danh gia hoc sinh',
    icon: <CalendarCheck2 className="h-4 w-4 shrink-0" />,
    roles: [UserRole.SUPER_ADMIN, UserRole.CLUB_ADMIN, UserRole.CLUB_TEACHER],
  },
  {
    href: '/club-admin/teachers',
    label: 'Giáo viên phụ trách',
    group: 'Câu lạc bộ & Lịch',
    keywords: 'giao vien phu trach phan cong clb',
    icon: <UserCheck className="h-4 w-4 shrink-0" />,
    roles: [UserRole.CLUB_ADMIN, UserRole.SUPER_ADMIN],
  },
  {
    href: '/homeroom/absence',
    label: 'Báo vắng trực tiếp',
    group: 'Lớp học & Học sinh',
    keywords: 'bao vang xin nghi gvcn pcn gvbt',
    icon: <CalendarX2 className="h-4 w-4 shrink-0" />,
    roles: [
      UserRole.HOMEROOM_TEACHER,
      UserRole.TRANSPORT_STAFF,
      UserRole.MEDIA_STAFF,
      UserRole.CLUB_ADMIN,
      UserRole.SUPER_ADMIN,
    ],
  },
  {
    href: '/homeroom/students',
    label: 'Học sinh CLB lớp',
    group: 'Lớp học & Học sinh',
    keywords: 'hoc sinh clb lop danh sach',
    icon: <Users className="h-4 w-4 shrink-0" />,
    roles: [
      UserRole.HOMEROOM_TEACHER,
      UserRole.TRANSPORT_STAFF,
      UserRole.MEDIA_STAFF,
      UserRole.CLUB_ADMIN,
      UserRole.SUPER_ADMIN,
    ],
  },
  {
    href: '/homeroom/schedule',
    label: 'Lịch CLB của lớp',
    group: 'Lớp học & Học sinh',
    keywords: 'lich clb lop tuan',
    icon: <CalendarRange className="h-4 w-4 shrink-0" />,
    roles: [
      UserRole.HOMEROOM_TEACHER,
      UserRole.TRANSPORT_STAFF,
      UserRole.MEDIA_STAFF,
      UserRole.CLUB_ADMIN,
      UserRole.SUPER_ADMIN,
    ],
  },
  {
    href: '/transport',
    label: 'Xe tuyến',
    group: 'Vận hành & Liên lạc',
    keywords: 'xe tuyen bus dua don hoc sinh thong bao',
    icon: <Bus className="h-4 w-4 shrink-0" />,
    roles: [
      UserRole.SUPER_ADMIN,
      UserRole.CLUB_ADMIN,
      UserRole.CLUB_TEACHER,
      UserRole.TRANSPORT_STAFF,
      UserRole.HOMEROOM_TEACHER,
    ],
  },
  {
    href: '/parent-notifications',
    label: 'Thông báo phụ huynh',
    group: 'Vận hành & Liên lạc',
    keywords: 'thong bao phu huynh email lich su gui mail',
    icon: <Mail className="h-4 w-4 shrink-0" />,
    roles: [
      UserRole.SUPER_ADMIN,
      UserRole.CLUB_ADMIN,
      UserRole.HOMEROOM_TEACHER,
      UserRole.TRANSPORT_STAFF,
    ],
  },
  {
    href: '/club-admin/media',
    label: 'Truyền thông hoạt động',
    group: 'Vận hành & Liên lạc',
    keywords: 'truyen thong hoat dong bai viet tin tuc',
    icon: <Megaphone className="h-4 w-4 shrink-0" />,
    roles: [UserRole.CLUB_ADMIN, UserRole.SUPER_ADMIN],
  },
  {
    href: '/club-admin/reports',
    label: 'Báo cáo tổng hợp',
    group: 'Vận hành & Liên lạc',
    keywords: 'bao cao tong hop chuyen can clb',
    icon: <BarChart3 className="h-4 w-4 shrink-0" />,
    roles: [UserRole.CLUB_ADMIN, UserRole.SUPER_ADMIN],
  },
  {
    href: '/club-admin/absence-alerts',
    label: 'Cảnh báo vắng học',
    group: 'Vận hành & Liên lạc',
    keywords: 'canh bao vang hoc som theo doi nghi hoc',
    icon: <ShieldAlert className="h-4 w-4 shrink-0" />,
    roles: [
      UserRole.CLUB_ADMIN,
      UserRole.SUPER_ADMIN,
      UserRole.HOMEROOM_TEACHER,
    ],
  },
];

let cachedAuthUser: AuthUser | null = null;
let cachedTheme: 'light' | 'dark' | null = null;
let cachedSidebarPinned = false;

export default function DashboardShell({
  title,
  hideHeader = false,
  children,
}: {
  title?: string;
  hideHeader?: boolean;
  children: (user: AuthUser, theme: 'light' | 'dark') => React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(() => cachedAuthUser);
  const [loading, setLoading] = useState(() => !cachedAuthUser);

  const [theme, setTheme] = useState<'light' | 'dark'>(
    () => cachedTheme ?? 'light',
  );
  const [sidebarPinned, setSidebarPinned] = useState(
    () => cachedSidebarPinned,
  );
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const userMenuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const isExpanded = sidebarPinned || sidebarHovered;
  const isDark = theme === 'dark';

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('scms_theme');
      if (saved === 'dark' || saved === 'light') {
        cachedTheme = saved;
        setTheme(saved);
        document.documentElement.classList.toggle('dark', saved === 'dark');
      }
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    cachedTheme = theme;
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    cachedSidebarPinned = sidebarPinned;
  }, [sidebarPinned]);

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      cachedTheme = next;
      try {
        window.localStorage.setItem('scms_theme', next);
      } catch {
        // Ignore
      }
      return next;
    });
  };

  useEffect(() => {
    let active = true;
    const loadUser = async () => {
      try {
        const res = await fetchWithAuth('/auth/me');
        if (!res.ok) {
          cachedAuthUser = null;
          router.replace('/');
          return;
        }
        const data = (await res.json()) as { user?: AuthUser };
        if (active && data.user) {
          cachedAuthUser = data.user;
          setUser(data.user);
        } else if (active) {
          cachedAuthUser = null;
          router.replace('/');
        }
      } catch {
        if (!cachedAuthUser) {
          router.replace('/');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    loadUser();
    return () => {
      active = false;
    };
  }, [router]);

  // Ctrl+K / Cmd+K focuses the inline sidebar search bar
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSidebarPinned(true);
        setTimeout(() => searchInputRef.current?.focus(), 60);
      } else if (e.key === 'Escape') {
        setUserMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        userMenuRef.current &&
        !userMenuRef.current.contains(e.target as Node)
      ) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleLogout = async () => {
    setUserMenuOpen(false);
    cachedAuthUser = null;
    cachedSidebarPinned = false;
    try {
      await fetch(`${API_BASE_URL}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
    } catch {
      // Ignore
    }
    document.documentElement.classList.remove('dark');
    window.location.href = '/';
  };

  const allowedItems = useMemo(
    () =>
      user ? NAV_ITEMS.filter((item) => item.roles.includes(user.role)) : [],
    [user],
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allowedItems;
    return allowedItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q),
    );
  }, [allowedItems, searchQuery]);

  if (loading) {
    return (
      <div
        className={`flex min-h-screen items-center justify-center ${
          isDark ? 'bg-[#0E1117]' : 'bg-[#FAF9F7]'
        }`}
      >
        <Loader2 className="h-7 w-7 animate-spin text-[#F37021]" />
      </div>
    );
  }

  if (!user) return null;

  const renderSidebarBody = (expanded: boolean, isMobile = false) => (
    <div className="flex h-full flex-col px-3 py-5">
      <div className="flex min-h-0 flex-1 flex-col gap-4">
        {/* Top controls: Favicon Logo + Theme Toggle + Expand/Collapse Toggle (Image 1) */}
        <div
          className={`flex ${
            expanded
              ? 'items-center justify-between gap-2 px-1'
              : 'flex-col items-center gap-2.5'
          }`}
        >
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 overflow-hidden"
          >
            <img
              src="/favicon-32x32.png"
              alt="FClub SmartOps"
              className="h-8 w-8 shrink-0 rounded-xl object-cover"
            />
            {expanded && (
              <span
                className={`truncate font-display text-sm font-extrabold tracking-tight ${
                  isDark ? 'text-white' : 'text-[#0B0D12]'
                }`}
              >
                FClub SmartOps
              </span>
            )}
          </Link>

          <div
            className={`flex ${
              expanded ? 'items-center gap-1' : 'flex-col items-center gap-2'
            }`}
          >
            <button
              type="button"
              onClick={toggleTheme}
              title={isDark ? 'Chuyển sang nền sáng' : 'Chuyển sang nền tối'}
              aria-label={isDark ? 'Chuyển sang nền sáng' : 'Chuyển sang nền tối'}
              className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border transition ${
                isDark
                  ? 'border-amber-400/50 bg-white/5 text-amber-400 hover:bg-white/10'
                  : 'border-amber-500/40 bg-amber-50 text-amber-600 hover:bg-amber-100'
              }`}
            >
              {isDark ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            {!isMobile && (
              <button
                type="button"
                onClick={() => setSidebarPinned((v) => !v)}
                title={
                  sidebarPinned ? 'Thu gọn thanh bên' : 'Mở rộng thanh bên'
                }
                aria-label={
                  sidebarPinned ? 'Thu gọn thanh bên' : 'Mở rộng thanh bên'
                }
                className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl transition ${
                  isDark
                    ? 'text-white/60 hover:bg-white/10 hover:text-white'
                    : 'text-black/55 hover:bg-black/5 hover:text-[#0B0D12]'
                }`}
              >
                {sidebarPinned ? (
                  <PanelLeftClose className="h-4 w-4" />
                ) : (
                  <PanelLeftOpen className="h-4 w-4" />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Inline Search inside Sidebar (Ctrl+K / ⌘K) */}
        {expanded ? (
          <div
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs transition ${
              isDark
                ? 'border-white/10 bg-white/[0.06] text-white'
                : 'border-black/10 bg-[#FAF9F7] text-[#0B0D12]'
            }`}
          >
            <Search
              className={`h-3.5 w-3.5 shrink-0 ${
                isDark ? 'text-white/50' : 'text-black/45'
              }`}
            />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm kiếm..."
              className="w-full bg-transparent text-xs outline-none placeholder:text-current placeholder:opacity-45"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="cursor-pointer opacity-50 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <kbd
                className={`shrink-0 rounded px-1.5 py-0.5 font-sans text-[10px] font-bold ${
                  isDark
                    ? 'bg-white/10 text-white/75'
                    : 'bg-black/[0.07] text-black/60'
                }`}
              >
                ⌘K
              </kbd>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setSidebarPinned(true);
              setTimeout(() => searchInputRef.current?.focus(), 60);
            }}
            title="Tìm kiếm (Ctrl+K)"
            aria-label="Tìm kiếm"
            className={`mx-auto flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl transition ${
              isDark
                ? 'bg-white/[0.06] text-white/70 hover:bg-white/10'
                : 'bg-[#FAF9F7] text-black/60 hover:bg-black/5'
            }`}
          >
            <Search className="h-4 w-4" />
          </button>
        )}

        {/* Navigation Links grouped into sections (scrollable) */}
        <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
          {filteredItems.length === 0 ? (
            expanded && (
              <div className="px-3 py-4 text-center text-xs opacity-45">
                Không có kết quả
              </div>
            )
          ) : (
            filteredItems.map((item, idx) => {
              const prevGroup = idx > 0 ? filteredItems[idx - 1].group : null;
              const showGroupHeader = item.group !== prevGroup && item.group !== 'Tổng quan';
              const active =
                pathname === item.href ||
                (item.href !== '/dashboard' && pathname.startsWith(item.href)) ||
                (item.href === '/schedule' && pathname.startsWith('/attendance'));
              return (
                <div key={item.href}>
                  {showGroupHeader && (
                    expanded ? (
                      <div
                        className={`px-3 pb-1 pt-3 text-[10px] font-bold uppercase tracking-wider ${
                          isDark ? 'text-white/40' : 'text-black/40'
                        }`}
                      >
                        {item.group}
                      </div>
                    ) : (
                      <div
                        className={`mx-2 my-2 border-t ${
                          isDark ? 'border-white/10' : 'border-black/10'
                        }`}
                      />
                    )
                  )}
                  <Link
                    href={item.href}
                    title={!expanded ? item.label : undefined}
                    onClick={() => {
                      if (isMobile) setMobileNavOpen(false);
                    }}
                    className={`flex items-center rounded-xl py-2.5 text-sm font-semibold transition ${
                      expanded ? 'gap-3 px-3' : 'justify-center px-2'
                    } ${
                      active
                        ? isDark
                          ? 'bg-white/12 text-white'
                          : 'bg-black/[0.06] text-[#0B0D12]'
                        : isDark
                          ? 'text-white/65 hover:bg-white/[0.06] hover:text-white'
                          : 'text-black/65 hover:bg-black/[0.035] hover:text-[#0B0D12]'
                    }`}
                  >
                    <span
                      className={
                        active
                          ? 'text-[#F37021]'
                          : isDark
                            ? 'text-white/60'
                            : 'text-black/55'
                      }
                    >
                      {item.icon}
                    </span>
                    {expanded && <span className="truncate">{item.label}</span>}
                  </Link>
                </div>
              );
            })
          )}
        </nav>
      </div>

      {/* Bottom Sidebar: Left = Avatar + Name (opens profile + logout), Right = Notification Bell */}
      <div
        className={`mt-3 shrink-0 border-t pt-3.5 ${
          isDark ? 'border-white/10' : 'border-black/8'
        }`}
      >
        <div
          className={`flex ${
            expanded
              ? 'items-center justify-between gap-2'
              : 'flex-col items-center gap-2.5'
          }`}
        >
          <div ref={userMenuRef} className="relative min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setUserMenuOpen((prev) => !prev)}
              title={!expanded ? user.fullName : undefined}
              className={`flex w-full cursor-pointer items-center rounded-xl py-1.5 transition ${
                expanded ? 'gap-2.5 px-2' : 'justify-center px-1'
              } ${isDark ? 'hover:bg-white/10' : 'hover:bg-black/[0.04]'}`}
            >
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.fullName}
                  referrerPolicy="no-referrer"
                  className="h-8 w-8 shrink-0 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F37021] text-xs font-bold text-white">
                  {user.fullName.charAt(0).toUpperCase()}
                </span>
              )}
              {expanded && (
                <span
                  className={`truncate text-xs font-bold ${
                    isDark ? 'text-white' : 'text-[#0B0D12]'
                  }`}
                >
                  {user.fullName}
                </span>
              )}
            </button>

            {userMenuOpen && (
              <div
                className={`absolute bottom-full left-0 z-50 mb-2.5 w-60 overflow-hidden rounded-2xl border p-2 shadow-2xl ${
                  isDark
                    ? 'border-white/10 bg-[#161B22] text-white'
                    : 'border-black/10 bg-white text-[#0B0D12]'
                }`}
              >
                <div
                  className={`border-b px-3 py-2 ${
                    isDark ? 'border-white/10' : 'border-black/8'
                  }`}
                >
                  <div className="truncate text-sm font-bold">
                    {user.fullName}
                  </div>
                  <div className="truncate text-xs opacity-55">{user.email}</div>
                </div>
                <div className="mt-1 space-y-1">
                  <Link
                    href="/setting"
                    onClick={() => {
                      setUserMenuOpen(false);
                      if (isMobile) setMobileNavOpen(false);
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition hover:bg-[#F37021]/10 hover:text-[#F37021]`}
                  >
                    <Settings className="h-4 w-4" />
                    <span>Thông tin cá nhân</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-red-500 transition hover:bg-red-500/10"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Đăng xuất</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="shrink-0">
            <NotificationBell currentUser={user} popoverPosition="top-right" />
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className={`flex min-h-screen transition-colors duration-200 ${
        isDark ? 'bg-[#0E1117] text-white' : 'bg-[#FAF9F7] text-[#0B0D12]'
      }`}
    >
      {/* Desktop Sidebar */}
      <aside
        onMouseEnter={() => setSidebarHovered(true)}
        onMouseLeave={() => setSidebarHovered(false)}
        className={`hidden shrink-0 border-r transition-all duration-300 lg:block ${
          isDark
            ? 'border-white/10 bg-[#161B22]'
            : 'border-black/10 bg-white'
        } ${isExpanded ? 'w-64' : 'w-[76px]'}`}
      >
        <div className="sticky top-0 h-screen">
          {renderSidebarBody(isExpanded)}
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-50 flex bg-black/45 backdrop-blur-xs lg:hidden"
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className={`relative h-full w-64 shadow-2xl ${
              isDark ? 'bg-[#161B22] text-white' : 'bg-white text-[#0B0D12]'
            }`}
          >
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Đóng menu"
              className="absolute right-3 top-5 rounded-lg p-1.5 opacity-60 hover:opacity-100"
            >
              <X className="h-5 w-5" />
            </button>
            {renderSidebarBody(true, true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col transition-all duration-300">
        {/* Mobile menu button when hideHeader is true */}
        {hideHeader ? (
          <div className="px-5 pt-5 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Mở menu"
              className={`inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border ${
                isDark
                  ? 'border-white/10 bg-[#161B22] text-white'
                  : 'border-black/10 bg-white text-[#0B0D12]'
              }`}
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <header
            className={`sticky top-0 z-30 flex items-center gap-3 border-b px-5 py-3.5 backdrop-blur-md sm:px-8 ${
              isDark
                ? 'border-white/10 bg-[#161B22]/90'
                : 'border-black/8 bg-white/90'
            }`}
          >
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Mở menu"
              className={`inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border lg:hidden ${
                isDark
                  ? 'border-white/10 bg-[#161B22] text-white'
                  : 'border-black/10 bg-white text-[#0B0D12]'
              }`}
            >
              <Menu className="h-4 w-4" />
            </button>
            {title && (
              <h1 className="font-display text-lg font-extrabold tracking-tight sm:text-xl">
                {title}
              </h1>
            )}
          </header>
        )}

        <main className="flex-1 p-5 sm:p-8">{children(user, theme)}</main>
      </div>
    </div>
  );
}
