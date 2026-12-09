'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { AuthUser, USER_ROLE_LABELS } from '@scms/shared';
import { notification } from 'antd';
import LoginModal from './LoginModal';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  Globe,
  Instagram,
  LogIn,
  LogOut,
  Phone,
  Settings,
  Youtube,
} from 'lucide-react';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

const TIMELINE_STEPS = [
  {
    step: '01',
    title: 'GHI DANH & HỒ SƠ MÃ SỐ HỌC SINH',
    desc: 'Quản lý danh sách câu lạc bộ theo năm học và đồng bộ hồ sơ học sinh duy nhất theo mã số học sinh qua thao tác nhập và xuất Excel chuẩn hóa.',
    cardTitle: 'LỊCH ĐỊNH KỲ & HỌC BÙ',
    cardDesc:
      'Sắp xếp lịch sinh hoạt cố định hàng tuần, linh hoạt tạo buổi học bù và phân công giáo viên phụ trách từng lớp.',
  },
  {
    step: '02',
    title: 'ĐIỂM DANH & CẢNH BÁO TỰ ĐỘNG',
    desc: 'Giáo viên câu lạc bộ điểm danh nhanh trên điện thoại, ghi nhận xét buổi học và tự động gửi cảnh báo khi học sinh vắng mặt.',
    cardTitle: 'TRUNG TÂM THÔNG BÁO PHỤ HUYNH',
    cardDesc:
      'Gửi thông báo qua thư điện tử và tin nhắn với trạng thái xử lý minh bạch, tuyệt đối không báo gửi thành công giả.',
  },
  {
    step: '03',
    title: 'XE TUYẾN & TRUYỀN THÔNG AN TOÀN',
    desc: 'Điều phối tuyến xe đưa đón, duyệt thay đổi phương án ra về và xác nhận bàn giao học sinh an toàn sau mỗi buổi học.',
    cardTitle: 'DUYỆT BÀI & QUYỀN HÌNH ẢNH',
    cardDesc:
      'Quản lý bài viết truyền thông và tự động chặn đăng nếu học sinh trong ảnh chưa được phụ huynh đồng ý sử dụng hình ảnh.',
  },
];

const SERVICES = [
  { num: '01/', label: 'ĐIỂM DANH VÀ NHẬN XÉT', align: 'left' as const, slot: 'Ảnh 01' },
  { num: '02/', label: 'HỒ SƠ HỌC SINH & EXCEL', align: 'right' as const, slot: 'Ảnh 02' },
  { num: '03/', label: 'LỊCH SINH HOẠT & HỌC BÙ', align: 'left' as const, slot: 'Ảnh 03' },
  { num: '04/', label: 'CẢNH BÁO VẮNG HỌC', align: 'right' as const, slot: 'Ảnh 04' },
  { num: '05/', label: 'XE TUYẾN VÀ BÀN GIAO', align: 'left' as const, slot: 'Ảnh 05' },
  { num: '06/', label: 'TRUYỀN THÔNG VÀ BÁO CÁO', align: 'right' as const, slot: 'Ảnh 06' },
];

function WordReveal({
  text,
  className = '',
  immediate = false,
}: {
  text: string;
  className?: string;
  immediate?: boolean;
}) {
  const words = text.split(' ');
  return (
    <span className={`inline-block ${className}`} data-word-reveal={immediate ? 'immediate' : 'scroll'}>
      {words.map((word, idx) => (
        <span
          key={`${word}-${idx}`}
          className="inline-block overflow-hidden px-1.5 py-3 align-bottom"
        >
          <span className="word-item inline-block will-change-transform">
            {word}
            {idx < words.length - 1 ? '\u00A0' : ''}
          </span>
        </span>
      ))}
    </span>
  );
}

export default function LandingStory() {
  const rootRef = useRef<HTMLDivElement>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const servicesBoxRef = useRef<HTMLDivElement>(null);
  const anchorBadgeRef = useRef<HTMLSpanElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const timelineSlideRef = useRef<HTMLDivElement>(null);

  const [timelineIdx, setTimelineIdx] = useState(0);
  const [timelineDir, setTimelineDir] = useState<1 | -1>(1);
  const [hoveredService, setHoveredService] = useState<number | null>(null);
  const [cursorVisible, setCursorVisible] = useState(false);
  const router = useRouter();
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginNotice, setLoginNotice] = useState<string | undefined>(undefined);
  const [redirectToAttendance, setRedirectToAttendance] = useState(false);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);

  const userMenuRef = useRef<HTMLDivElement>(null);
  const [notifyApi, contextHolder] = notification.useNotification();

  const handleAttendanceClick = () => {
    const allowedRoles = new Set([
      'SUPER_ADMIN',
      'CLUB_ADMIN',
      'CLUB_TEACHER',
      'HOMEROOM_TEACHER',
    ]);
    if (!currentUser) {
      setLoginNotice('Vui lòng đăng nhập để sử dụng chức năng Điểm danh.');
      setRedirectToAttendance(true);
      setLoginOpen(true);
      return;
    }
    if (!allowedRoles.has(currentUser.role)) {
      notifyApi.warning({
        title: 'Chưa có quyền truy cập',
        description: 'Tài khoản của bạn chưa được cấp quyền Giáo viên hoặc Quản lý CLB để điểm danh.',
        placement: 'topRight',
        duration: 4,
      });
      return;
    }
    router.push('/attendance');
  };

  // Check current session via HttpOnly Cookie on mount
  useEffect(() => {
    let active = true;
    const loadCurrentUser = async () => {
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
        if (res.ok && active) {
          const data = (await res.json()) as { user?: AuthUser };
          if (data.user) setCurrentUser(data.user);
        }
      } catch {
        // Backend offline or unauthenticated
      }
    };
    loadCurrentUser();
    return () => {
      active = false;
    };
  }, []);

  // Prefetch /attendance route when authenticated so navigation feels instant
  useEffect(() => {
    if (currentUser) {
      router.prefetch('/attendance');
    }
  }, [currentUser, router]);

  // Close user dropdown when clicking outside
  useEffect(() => {
    if (!userMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [userMenuOpen]);

  const handleLogout = async () => {
    try {
      await fetch(`${API_BASE_URL}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
    } catch {
      // Ignore network error on logout
    }
    setCurrentUser(null);
    setUserMenuOpen(false);
    notifyApi.success({
      title: 'Đã đăng xuất',
      description: 'Phiên đăng nhập của bạn đã được thu hồi an toàn.',
      placement: 'topRight',
      duration: 3,
    });
  };

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.config({ ignoreMobileResize: true });

    const lenis = new Lenis({
      lerp: 0.08,
      smoothWheel: true,
      wheelMultiplier: 0.75,
      touchMultiplier: 1.1,
    });
    lenisRef.current = lenis;

    lenis.on('scroll', ScrollTrigger.update);

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);

    const ctx = gsap.context(() => {
      // Immediate Hero word-reveal
      gsap.from('[data-word-reveal="immediate"] .word-item', {
        yPercent: 115,
        opacity: 0,
        duration: 0.85,
        stagger: 0.06,
        ease: 'power3.out',
      });

      gsap.from('.hero-fade', {
        y: 24,
        opacity: 0,
        duration: 0.8,
        stagger: 0.1,
        delay: 0.15,
        ease: 'power3.out',
      });

      // Bidirectional word-reveal on scroll
      rootRef.current?.querySelectorAll<HTMLElement>('[data-word-reveal="scroll"]').forEach((container) => {
        const words = container.querySelectorAll('.word-item');
        gsap.fromTo(
          words,
          { yPercent: 110, opacity: 0 },
          {
            yPercent: 0,
            opacity: 1,
            duration: 0.7,
            stagger: 0.04,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: container,
              start: 'top 95%',
              end: 'top 25%',
              toggleActions: 'play none none reverse',
            },
          },
        );
      });

      // Featured Work cards: zoom from left + badge flies up fast from bottom; reverses in exact order
      rootRef.current?.querySelectorAll<HTMLElement>('[data-zoom-card]').forEach((card) => {
        const badge = card.querySelector<HTMLElement>('[data-card-badge]');
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: card,
            start: 'top 90%',
            toggleActions: 'play none none reverse',
          },
        });

        tl.fromTo(
          card,
          { scale: 0.48, opacity: 0, transformOrigin: 'left center' },
          { scale: 1, opacity: 1, duration: 0.65, ease: 'power3.out' },
          0,
        );

        if (badge) {
          tl.fromTo(
            badge,
            { y: 140, scale: 0.78, opacity: 0 },
            { y: 0, scale: 1, opacity: 1, duration: 0.32, ease: 'power4.out' },
            0.35,
          );
        }
      });

      // Hero parallax layers (foreground text vs background campus image)
      gsap.to('[data-parallax-hero-img]', {
        yPercent: 18,
        scale: 1.06,
        ease: 'none',
        scrollTrigger: {
          trigger: '#top',
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      });

      gsap.to('[data-parallax-hero-text]', {
        y: -55,
        opacity: 0.35,
        ease: 'none',
        scrollTrigger: {
          trigger: '#top',
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      });

      // Subtle section depth parallax
      rootRef.current?.querySelectorAll<HTMLElement>('[data-parallax]').forEach((el) => {
        const offset = Number(el.dataset.parallax || 30);
        gsap.fromTo(
          el,
          { y: -offset },
          {
            y: offset,
            ease: 'none',
            scrollTrigger: {
              trigger: el,
              start: 'top bottom',
              end: 'bottom top',
              scrub: 0.8,
            },
          },
        );
      });

      // Bidirectional reveal for text blocks
      rootRef.current?.querySelectorAll<HTMLElement>('.reveal-up').forEach((el) => {
        gsap.fromTo(
          el,
          { y: 32, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.75,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: el,
              start: 'top 95%',
              toggleActions: 'play none none reverse',
            },
          },
        );
      });

      // Cursor-driven perspective tilt on Featured Work action buttons
      rootRef.current?.querySelectorAll<HTMLElement>('[data-tilt-btn]').forEach((btn) => {
        const parentCard = btn.closest<HTMLElement>('[data-zoom-card]') || btn;
        const onMove = (e: MouseEvent) => {
          const rect = parentCard.getBoundingClientRect();
          const relX = (e.clientX - rect.left) / rect.width - 0.5;
          const relY = (e.clientY - rect.top) / rect.height - 0.5;
          gsap.to(btn, {
            rotateX: -relY * 32,
            rotateY: relX * 32,
            x: relX * 16,
            y: relY * 16,
            scale: 1.12,
            transformPerspective: 420,
            duration: 0.2,
            ease: 'power2.out',
            overwrite: 'auto',
          });
        };
        const onLeave = () => {
          gsap.to(btn, {
            rotateX: 0,
            rotateY: 0,
            x: 0,
            y: 0,
            scale: 1,
            duration: 0.4,
            ease: 'elastic.out(1, 0.5)',
            overwrite: 'auto',
          });
        };
        parentCard.addEventListener('mousemove', onMove);
        parentCard.addEventListener('mouseleave', onLeave);
      });
    }, rootRef);

    return () => {
      ctx.revert();
      cancelAnimationFrame(rafId);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  // Cursor-following yellow circle: pops from the "!" badge and zooms down to cursor; zooms back in on leave
  useEffect(() => {
    const section = servicesBoxRef.current;
    const cursor = cursorRef.current;
    const anchor = anchorBadgeRef.current;
    if (!section || !cursor) return;

    gsap.set(cursor, { x: -300, y: -300, scale: 0, opacity: 0 });

    const handleEnter = (e: MouseEvent) => {
      setCursorVisible(true);
      if (anchor) {
        gsap.to(anchor, { scale: 0, opacity: 0, duration: 0.2, ease: 'power2.in', overwrite: 'auto' });
        const rect = anchor.getBoundingClientRect();
        const startX = rect.left + rect.width / 2 - 48;
        const startY = rect.top + rect.height / 2 - 48;
        gsap.fromTo(
          cursor,
          { x: startX, y: startY, scale: 1.05, opacity: 1 },
          {
            x: e.clientX - 48,
            y: e.clientY - 48,
            scale: 0.78,
            opacity: 1,
            duration: 0.36,
            ease: 'back.out(1.4)',
            overwrite: 'auto',
          },
        );
      }
    };

    const handleMove = (e: MouseEvent) => {
      setCursorVisible(true);
      gsap.to(cursor, {
        x: e.clientX - 48,
        y: e.clientY - 48,
        scale: 0.78,
        duration: 0.16,
        ease: 'power3.out',
        overwrite: 'auto',
      });
    };

    const handleLeave = () => {
      setCursorVisible(false);
      setHoveredService(null);
      gsap.to(cursor, {
        scale: 0,
        opacity: 0,
        duration: 0.18,
        ease: 'power2.in',
        overwrite: 'auto',
      });
      if (anchor) {
        gsap.fromTo(
          anchor,
          { scale: 0.3, opacity: 0 },
          { scale: 1, opacity: 1, duration: 0.38, ease: 'back.out(1.7)', overwrite: 'auto' },
        );
      }
    };

    section.addEventListener('mouseenter', handleEnter);
    section.addEventListener('mousemove', handleMove);
    section.addEventListener('mouseleave', handleLeave);
    return () => {
      section.removeEventListener('mouseenter', handleEnter);
      section.removeEventListener('mousemove', handleMove);
      section.removeEventListener('mouseleave', handleLeave);
    };
  }, []);

  // GSAP slide transition when timeline pagination changes
  useEffect(() => {
    if (!timelineSlideRef.current) return;
    gsap.fromTo(
      timelineSlideRef.current,
      { x: timelineDir * 56, opacity: 0 },
      { x: 0, opacity: 1, duration: 0.55, ease: 'power3.out', overwrite: 'auto' },
    );
  }, [timelineIdx, timelineDir]);

  const handleTimelineStep = (dir: 1 | -1) => {
    setTimelineDir(dir);
    setTimelineIdx((prev) => (prev + dir + TIMELINE_STEPS.length) % TIMELINE_STEPS.length);
  };

  const scrollToSection = (selector: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    if (lenisRef.current) {
      lenisRef.current.scrollTo(selector, { duration: 1.4 });
    } else {
      document.querySelector(selector)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const currentTimeline = TIMELINE_STEPS[timelineIdx];

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setSubscribed(true);
    setNewsletterEmail('');
  };

  return (
    <div ref={rootRef} className="min-h-screen bg-[#FAF9F7] text-[#0B0D12]">
      {contextHolder}
      {/* 1. HERO SECTION NỀN ĐEN TUYỀN (#000000) — GỌN TRONG ĐÚNG 1 MÀN HÌNH (h-screen) */}
      <section
        id="top"
        className="relative flex h-screen min-h-[700px] flex-col overflow-hidden bg-[#000000] pt-0 text-white"
      >
        <div className="hero-fade pointer-events-none absolute inset-x-0 bottom-0 top-[110px] z-0 w-full sm:top-[120px]">
          <img
            data-parallax-hero-img
            src="/images/hero-event.jpg"
            alt="FPT Education Hue Campus"
            className="block h-full w-full object-cover object-[center_20%] will-change-transform"
          />
        </div>

        <div className="relative z-50 px-4 sm:px-8">
          <header className="relative z-50 mx-auto flex w-full max-w-3xl items-center justify-between rounded-b-2xl bg-white px-6 py-3 text-[#0B0D12] shadow-md">
            <a
              href="#top"
              onClick={scrollToSection('#top')}
              className="font-display text-base font-bold tracking-tight text-[#0B0D12]"
            >
              EventManager
            </a>

            <nav className="hidden items-center gap-7 text-sm font-medium text-black/75 md:flex">
              <a href="#about" onClick={scrollToSection('#about')} className="transition hover:text-black">
                Giới thiệu
              </a>
              <a href="#featured" onClick={scrollToSection('#featured')} className="transition hover:text-black">
                Tính năng
              </a>
              <button
                type="button"
                onClick={handleAttendanceClick}
                className="cursor-pointer transition hover:text-[#F37021]"
              >
                Điểm danh
              </button>
              <a href="#contact" onClick={scrollToSection('#contact')} className="transition hover:text-black">
                Liên hệ
              </a>
            </nav>

            {currentUser ? (
              <div ref={userMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((prev) => !prev)}
                  className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-[#0B0D12]"
                >
                  {currentUser.avatarUrl ? (
                    <img
                      src={currentUser.avatarUrl}
                      alt={currentUser.fullName}
                      referrerPolicy="no-referrer"
                      className="h-8 w-8 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F37021] text-xs font-bold text-white">
                      {currentUser.fullName.charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="hidden max-w-[120px] truncate text-xs font-semibold sm:inline">
                    {currentUser.fullName}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-black/50 transition-transform ${
                      userMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {userMenuOpen && (
                  <div className="absolute right-0 z-50 mt-2.5 w-64 overflow-hidden rounded-2xl border border-black/10 bg-white p-2 text-[#0B0D12] shadow-xl">
                    <div className="border-b border-black/10 px-3 py-2.5">
                      <div className="truncate text-sm font-bold text-[#0B0D12]">
                        {currentUser.fullName}
                      </div>
                      <div className="truncate text-xs text-black/55">{currentUser.email}</div>
                      <span className="mt-1.5 inline-block rounded-md bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-[#F37021]">
                        {USER_ROLE_LABELS[currentUser.role] || currentUser.role}
                      </span>
                    </div>

                    <div className="mt-1 space-y-1">
                      <Link
                        href="/setting"
                        onClick={() => setUserMenuOpen(false)}
                        className="group flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-[#0B0D12] transition-colors duration-150 hover:bg-[#F37021]/10 hover:text-[#F37021]"
                      >
                        <Settings className="h-4 w-4 text-black/60 transition-colors group-hover:text-[#F37021]" />
                        <span>Cài đặt</span>
                      </Link>

                      <button
                        type="button"
                        onClick={handleLogout}
                        className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-red-600 transition-colors duration-150 hover:bg-red-50 hover:text-red-700"
                      >
                        <LogOut className="h-4 w-4" />
                        <span>Đăng xuất</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setLoginOpen(true)}
                className="login-shake inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#0B0D12] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-black/85"
              >
                <span>Đăng nhập</span>
                <LogIn className="h-4 w-4" />
              </button>
            )}
          </header>
        </div>

        <div data-parallax-hero-text className="relative z-10 mx-auto mt-10 w-full max-w-[1440px] px-4 sm:px-8">
          <h1 className="font-display text-5xl font-bold tracking-tight text-white sm:text-7xl lg:text-[96px] lg:leading-[1.02]">
            <WordReveal text="EVENTMANAGER" immediate />
          </h1>
          <div className="hero-fade mt-3 flex justify-end">
            <p className="max-w-[260px] text-right text-xs font-medium uppercase leading-relaxed tracking-wider text-white/75">
              QUẢN LÝ CÂU LẠC BỘ &amp; SỰ KIỆN TRƯỜNG HỌC TOÀN DIỆN
            </p>
          </div>
        </div>
      </section>

      {/* 2. PHẦN TUYÊN NGÔN NỀN SÁNG */}
      <section id="about" className="bg-[#FAF9F7] px-4 py-24 sm:px-8 sm:py-32">
        <div className="mx-auto max-w-[1440px]">
          <div className="font-display text-[clamp(2.8rem,8vw,7.5rem)] font-bold uppercase leading-[1.14] tracking-tight text-[#0B0D12]">
            <div className="text-left">
              <WordReveal text="ĐIỀU HÀNH" />
            </div>
            <div className="mt-1 text-right text-[#F37021]">
              <WordReveal text="CHUYÊN NGHIỆP" />
            </div>
            <div className="mt-1 text-center">
              <WordReveal text="CÂU LẠC BỘ" />
            </div>
          </div>

          <div className="reveal-up mt-14 flex justify-end md:pr-[6%]">
            <p className="max-w-sm text-sm leading-relaxed text-black/75 sm:text-base">
              Quản lý câu lạc bộ dễ dàng từ hồ sơ học sinh, lịch học, điểm danh di động đến đưa đón
              xe tuyến và truyền thông an toàn tại FPT School Huế.
            </p>
          </div>
        </div>
      </section>

      {/* 3. PHÂN HỆ NỔI BẬT */}
      <section id="featured" className="mx-auto max-w-[1440px] px-4 pb-24 sm:px-8">
        {/* Hàng 1 */}
        <div className="grid items-start gap-8 md:grid-cols-12">
          <div className="flex flex-col gap-10 md:col-span-7">
            <h2 className="font-display font-bold uppercase tracking-tight">
              <span className="block text-5xl leading-none text-[#F37021] sm:text-7xl">
                <WordReveal text="PHÂN HỆ" />
              </span>
              <span className="-mt-3 block text-2xl leading-none text-[#0B0D12] sm:text-4xl">
                <WordReveal text="NỔI BẬT" />
              </span>
            </h2>

            <div data-zoom-card className="group relative overflow-hidden rounded-[28px] bg-[#E5E2DC]">
              <div className="flex h-[360px] flex-col justify-between p-6 sm:h-[440px]">
                <div
                  data-card-badge
                  className="inline-block w-[260px] max-w-[85%] rounded-2xl bg-white px-5 py-4 text-sm font-bold uppercase leading-snug text-[#0B0D12] shadow-xs sm:text-base"
                >
                  ĐIỂM DANH DI ĐỘNG
                  <br />
                  &amp; LỊCH HỌC BÙ
                </div>
                <div className="flex items-end justify-between">
                  <span className="text-xs font-medium uppercase tracking-widest text-black/45">
                    Khung ảnh 01
                  </span>
                  <span
                    data-tilt-btn
                    className="flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-white text-[#0B0D12] shadow-sm will-change-transform sm:h-16 sm:w-16"
                  >
                    <ArrowUpRight className="h-5 w-5" />
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div data-parallax="24" className="flex flex-col gap-10 md:col-span-5">
            <div data-zoom-card className="group relative overflow-hidden rounded-[28px] bg-[#EAE6DF]">
              <div className="flex h-[240px] flex-col justify-between p-5 sm:h-[280px]">
                <div
                  data-card-badge
                  className="inline-block w-[240px] max-w-[85%] rounded-2xl bg-white px-5 py-4 text-xs font-bold uppercase leading-snug text-[#0B0D12] shadow-xs sm:text-sm"
                >
                  HỒ SƠ MÃ SỐ HỌC SINH &amp; NHẬP XUẤT EXCEL
                </div>
                <div className="flex items-end justify-between">
                  <span className="text-xs font-medium uppercase tracking-widest text-black/45">
                    Khung ảnh 02
                  </span>
                  <span
                    data-tilt-btn
                    className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-white text-[#0B0D12] shadow-sm will-change-transform sm:h-14 sm:w-14"
                  >
                    <ArrowUpRight className="h-5 w-5" />
                  </span>
                </div>
              </div>
            </div>

            <div className="reveal-up max-w-xs">
              <h3 className="font-display text-xl font-bold uppercase leading-snug sm:text-2xl">
                ĐIỂM DANH NHANH &amp; CẢNH BÁO SỚM
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-black/65">
                Mỗi học sinh có một hồ sơ duy nhất theo mã số học sinh. Điểm danh trên điện thoại
                xong là hệ thống tự báo ngay cho giáo viên chủ nhiệm nếu học sinh vắng mặt.
              </p>
            </div>
          </div>
        </div>

        {/* Hàng 2 */}
        <div className="mt-14 grid items-center gap-8 md:grid-cols-12">
          <div className="reveal-up md:col-span-3">
            <h3 className="font-display text-xl font-bold uppercase leading-snug sm:text-2xl">
              ĐƯA ĐÓN AN TOÀN &amp; BẢO VỆ HÌNH ẢNH
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-black/65">
              Phân quyền rõ ràng cho từng bộ phận: quản trị viên, giáo viên phụ trách, giáo viên
              chủ nhiệm, nhân viên xe tuyến và nhân viên truyền thông.
            </p>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 md:col-span-9">
            <div data-zoom-card className="group overflow-hidden rounded-[28px] bg-[#E8E4DC]">
              <div className="flex h-[300px] flex-col justify-between p-6 sm:h-[340px]">
                <div
                  data-card-badge
                  className="inline-block w-[240px] max-w-[85%] rounded-2xl bg-white px-5 py-4 text-xs font-bold uppercase leading-snug text-[#0B0D12] shadow-xs sm:text-sm"
                >
                  ĐIỀU PHỐI XE TUYẾN
                  <br />
                  &amp; XÁC NHẬN
                  <br />
                  BÀN GIAO HỌC SINH
                </div>
                <div className="flex items-end justify-between">
                  <span className="text-xs font-medium uppercase tracking-widest text-black/45">
                    Khung ảnh 03
                  </span>
                  <span
                    data-tilt-btn
                    className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-white text-[#0B0D12] shadow-sm will-change-transform sm:h-14 sm:w-14"
                  >
                    <ArrowUpRight className="h-5 w-5" />
                  </span>
                </div>
              </div>
            </div>

            <div data-zoom-card className="group overflow-hidden rounded-[28px] bg-[#E2E6EC]">
              <div className="flex h-[300px] flex-col justify-between p-6 sm:h-[340px]">
                <div
                  data-card-badge
                  className="inline-block w-[240px] max-w-[85%] rounded-2xl bg-white px-5 py-4 text-xs font-bold uppercase leading-snug text-[#0B0D12] shadow-xs sm:text-sm"
                >
                  TRUYỀN THÔNG DUYỆT BÀI
                  <br />
                  &amp; BẢO VỆ QUYỀN
                  <br />
                  HÌNH ẢNH
                </div>
                <div className="flex items-end justify-between">
                  <span className="text-xs font-medium uppercase tracking-widest text-black/45">
                    Khung ảnh 04
                  </span>
                  <span
                    data-tilt-btn
                    className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-white text-[#0B0D12] shadow-sm will-change-transform sm:h-14 sm:w-14"
                  >
                    <ArrowUpRight className="h-5 w-5" />
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. CHỨC NĂNG CỐT LÕI NỀN ĐEN (TẤT CẢ TEXT & ẢNH TRÊN 1 HÀNG DUY NHẤT) */}
      <section className="relative w-full bg-[#000000] px-4 py-24 text-white sm:px-8 sm:py-28">
        <div
          ref={cursorRef}
          className="pointer-events-none fixed left-0 top-0 z-50 flex h-24 w-24 items-center justify-center rounded-full bg-[#FDE047] text-[#0B0D12] opacity-0 shadow-2xl"
        >
          <ArrowUpRight className="h-8 w-8 stroke-[2.2]" />
        </div>

        <div className="mx-auto max-w-[1440px]">
          <div className="reveal-up mb-16 flex flex-col justify-between gap-6 md:flex-row md:items-start">
            <h2 className="font-display text-3xl font-bold uppercase leading-[1.15] text-white sm:text-5xl">
              <WordReveal text="CHÚNG TÔI BIẾN VẬN HÀNH" />
              <br />
              <span className="inline-flex flex-wrap items-center gap-4">
                <WordReveal text="THÀNH TRẢI NGHIỆM!" />
                {/* Nút tròn vàng chỉ có mũi tên ↗ nằm ngay cạnh dấu !; bay tới cursor khi vào vùng 01/... */}
                <span
                  ref={anchorBadgeRef}
                  className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#FDE047] text-[#0B0D12] shadow-xl sm:h-16 sm:w-16"
                >
                  <ArrowUpRight className="h-6 w-6 stroke-[2.2]" />
                </span>
              </span>
            </h2>

            <p className="max-w-xs text-sm leading-relaxed text-white/65 sm:text-base">
              Theo dõi sĩ số, gửi thông báo cho phụ huynh, xác nhận bàn giao xe tuyến và xuất báo
              cáo nhanh chóng chỉ trên một màn hình.
            </p>
          </div>

          <div
            ref={servicesBoxRef}
            className="mx-auto max-w-[1440px] cursor-none space-y-6 sm:space-y-9 [&_*]:cursor-none"
          >
            {SERVICES.map((srv, idx) => {
              const isActive = hoveredService === idx || (hoveredService === null && idx === 0);
              const rowLayout =
                srv.align === 'left'
                  ? idx === 2
                    ? 'justify-start md:pl-[4%]'
                    : idx === 4
                      ? 'justify-start md:pl-[2%]'
                      : 'justify-start'
                  : idx === 3
                    ? 'justify-end md:pr-[3%]'
                    : idx === 5
                      ? 'justify-end md:pr-[1%]'
                      : 'justify-end';

              return (
                <div
                  key={srv.label}
                  onMouseEnter={() => setHoveredService(idx)}
                  className={`flex w-full flex-nowrap items-center gap-5 sm:gap-8 ${rowLayout}`}
                >
                  {srv.align === 'right' && (
                    <div className="flex shrink-0 items-start gap-2.5 sm:gap-4">
                      <span className="pt-1 font-mono text-xs text-white/45 sm:text-sm">
                        {srv.num}
                      </span>
                      <div className="flex h-24 w-44 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-[#12141A] text-xs font-medium uppercase tracking-widest text-white/45 sm:h-28 sm:w-56 lg:h-32 lg:w-64">
                        {srv.slot}
                      </div>
                    </div>
                  )}

                  <div className="flex shrink-0 items-start gap-2.5 sm:gap-4">
                    {srv.align === 'left' && (
                      <span className="pt-1 font-mono text-xs text-white/45 sm:text-sm">
                        {srv.num}
                      </span>
                    )}
                    <span
                      className={`whitespace-nowrap font-display text-[clamp(1.75rem,4.4vw,4.35rem)] font-bold leading-none tracking-tight transition-colors duration-200 ${
                        isActive ? 'text-white' : 'text-white/30'
                      }`}
                    >
                      {srv.label}
                    </span>
                  </div>

                  {srv.align === 'left' && (
                    <div className="flex h-24 w-44 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-[#12141A] text-xs font-medium uppercase tracking-widest text-white/45 sm:h-28 sm:w-56 lg:h-32 lg:w-64">
                      {srv.slot}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. QUY TRÌNH VẬN HÀNH (TIMELINE + GSAP PAGINATION SLIDE) */}
      <section id="timeline" className="mx-auto max-w-[1440px] px-4 py-24 sm:px-8">
        <div className="reveal-up mb-10 flex items-center justify-between">
          <h2 className="font-display text-3xl font-bold uppercase leading-[1.15] tracking-tight sm:text-5xl">
            <WordReveal text="QUY TRÌNH VẬN HÀNH" />
          </h2>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => handleTimelineStep(-1)}
              aria-label="Bước trước"
              className="flex h-12 w-12 items-center justify-center rounded-full bg-black/5 text-[#0B0D12] transition hover:bg-[#0B0D12] hover:text-white"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => handleTimelineStep(1)}
              aria-label="Bước tiếp theo"
              className="flex h-12 w-12 items-center justify-center rounded-full bg-black/5 text-[#0B0D12] transition hover:bg-[#0B0D12] hover:text-white"
            >
              <ArrowRight className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div ref={timelineSlideRef} className="grid items-center gap-8 md:grid-cols-12">
          <div className="md:col-span-3">
            <div className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-[24px] bg-[#E8E4DC] text-xs font-medium uppercase tracking-widest text-black/45">
              Ảnh minh họa {currentTimeline.step}
            </div>
            <div className="mt-6">
              <h3 className="font-display text-xl font-bold uppercase leading-snug text-[#0B0D12]">
                {currentTimeline.title}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-black/65">{currentTimeline.desc}</p>
            </div>
          </div>

          <div data-parallax="-20" className="md:col-span-5">
            <div className="flex h-[360px] w-full items-center justify-center overflow-hidden rounded-[28px] bg-[#E2E6EC] text-xs font-medium uppercase tracking-widest text-black/45 sm:h-[440px]">
              Ảnh chính quy trình {currentTimeline.step}
            </div>
          </div>

          <div className="md:col-span-4">
            <div className="flex flex-col justify-between rounded-[24px] bg-[#0B0D12] p-8 text-white sm:p-10">
              <div>
                <h3 className="font-display text-xl font-bold uppercase leading-snug text-white">
                  {currentTimeline.cardTitle}
                </h3>
                <p className="mt-4 text-sm leading-relaxed text-white/70">
                  {currentTimeline.cardDesc}
                </p>
              </div>
              <a
                href="#contact"
                onClick={scrollToSection('#contact')}
                className="mt-8 inline-flex w-fit items-center gap-2.5 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[#0B0D12] transition duration-200 hover:-translate-y-0.5 hover:bg-[#F37021] hover:text-white hover:shadow-lg"
              >
                <span>Liên hệ đội ngũ</span>
                <Phone className="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 6. FOOTER */}
      <footer id="contact" className="bg-[#000000] px-4 py-14 text-white sm:px-8 sm:py-16">
        <div className="mx-auto max-w-[1440px]">
          <div className="text-center">
            <div className="font-display text-5xl font-bold tracking-tight text-white sm:text-7xl md:text-9xl">
              <WordReveal text="EVENTMANAGER" />
            </div>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-8 text-center">
              <div className="text-xs font-semibold uppercase tracking-wider text-white/70">
                KẾT NỐI TRÊN MẠNG XÃ HỘI
              </div>
              <div className="mt-5 flex items-center justify-center gap-3">
                <a
                  href="#contact"
                  aria-label="Instagram"
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#0B0D12] transition duration-200 hover:-translate-y-0.5 hover:scale-110 hover:bg-[#F37021] hover:text-white"
                >
                  <Instagram className="h-5 w-5" />
                </a>
                <a
                  href="#contact"
                  aria-label="YouTube"
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#0B0D12] transition duration-200 hover:-translate-y-0.5 hover:scale-110 hover:bg-[#F37021] hover:text-white"
                >
                  <Youtube className="h-5 w-5" />
                </a>
                <a
                  href="#contact"
                  aria-label="Website"
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#0B0D12] transition duration-200 hover:-translate-y-0.5 hover:scale-110 hover:bg-[#F37021] hover:text-white"
                >
                  <Globe className="h-5 w-5" />
                </a>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-8 text-center">
              <div className="text-xs font-semibold uppercase tracking-wider text-white/70">
                THÔNG TIN LIÊN HỆ
              </div>
              <div className="mt-4 space-y-1.5">
                <a
                  href="mailto:eventmanager@fpt.edu.vn"
                  className="block text-lg font-semibold text-white transition hover:text-[#F37021]"
                >
                  eventmanager@fpt.edu.vn
                </a>
                <a
                  href="tel:+842873005588"
                  className="block text-base font-medium text-white/80 transition hover:text-[#F37021]"
                >
                  +84 28 7300 5588
                </a>
              </div>
            </div>
          </div>

          <div className="mt-12 flex flex-col items-start justify-between gap-6 border-t border-white/10 pt-8 md:flex-row md:items-center">
            <form
              onSubmit={handleSubscribe}
              className="flex w-full max-w-md items-center justify-between rounded-xl bg-white px-4 py-2.5 text-[#0B0D12]"
            >
              <input
                type="email"
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder={
                  subscribed ? 'Đã đăng ký nhận thông báo!' : 'Đăng ký nhận bản tin câu lạc bộ'
                }
                className="w-full bg-transparent text-sm outline-none placeholder:text-black/45"
              />
              <button
                type="submit"
                aria-label="Đăng ký"
                className="ml-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0B0D12] text-white transition hover:bg-[#F37021]"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <div className="text-sm leading-relaxed text-white/60 md:text-right">
              <div>Khu Đô thị Mới An Vân Dương, Phường Thủy Thanh</div>
              <div>Thị xã Hương Thủy, Thành phố Huế</div>
              <div>FPT School Huế • EventManager</div>
            </div>
          </div>
        </div>
      </footer>

      <LoginModal
        open={loginOpen}
        notice={loginNotice}
        onClose={() => {
          setLoginOpen(false);
          setLoginNotice(undefined);
          setRedirectToAttendance(false);
        }}
        onAuthSuccess={(user) => {
          setCurrentUser(user);
          if (redirectToAttendance) {
            setRedirectToAttendance(false);
            setLoginNotice(undefined);
            router.push('/attendance');
          }
        }}
      />
    </div>
  );
}
