'use client';

import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Globe,
  Instagram,
  Phone,
  Sparkles,
  Star,
  Youtube,
} from 'lucide-react';


const TIMELINE_STEPS = [
  {
    step: '01',
    title: 'RESEARCH AND CONSULTATION',
    desc: 'Conducting meetings with student clubs & FPT faculties to align goals, budget, and campus impact.',
    cardTitle: 'PLANNING AND CONCEPT CREATION',
    cardDesc:
      'Development of a detailed event blueprint, including venue, stage tech, and seamless participant flow.',
  },
  {
    step: '02',
    title: 'PRODUCTION & STAGE TECH',
    desc: 'Coordinating lighting, sound, LED visuals, and check-in systems tailored for FPT University events.',
    cardTitle: 'LIVE EXECUTION & SAFETY',
    cardDesc:
      'Real-time attendance tracking, transport coordination, and dedicated backstage operations.',
  },
  {
    step: '03',
    title: 'MEDIA & POST-EVENT IMPACT',
    desc: 'Capturing unforgettable moments with strict consent governance and instant highlight recaps.',
    cardTitle: 'ANALYTICS & COMMUNITY',
    cardDesc:
      'Delivering attendance insights, feedback scores, and curated media galleries for every club.',
  },
];

const SERVICES = [
  { num: '01/', label: 'MANAGEMENT', align: 'left' as const, indent: 'pl-0' },
  { num: '02/', label: 'CORPORATE', align: 'right' as const, indent: 'md:pl-[14%]' },
  { num: '03/', label: 'CONFERENCE', align: 'left' as const, indent: 'md:pl-[5%]' },
  { num: '04/', label: 'MARKETING', align: 'right' as const, indent: 'md:pl-[10%]' },
];

function ServiceThumb({ index }: { index: number }) {
  if (index === 0) {
    return (
      <svg viewBox="0 0 120 76" className="h-full w-full">
        <rect width="120" height="76" fill="#FFFFFF" />
        <circle cx="92" cy="18" r="14" fill="#FDE047" opacity="0.4" />
        <rect x="26" y="42" width="68" height="26" rx="6" fill="#F37021" />
        <rect x="34" y="28" width="52" height="16" rx="5" fill="#FB923C" />
        <rect x="57" y="14" width="6" height="14" rx="2" fill="#0066B3" />
        <circle cx="60" cy="11" r="4" fill="#FACC15" />
        <circle cx="20" cy="24" r="3" fill="#F37021" />
        <circle cx="102" cy="52" r="3.5" fill="#0066B3" />
      </svg>
    );
  }
  if (index === 1) {
    return (
      <svg viewBox="0 0 120 76" className="h-full w-full">
        <rect width="120" height="76" fill="#FFFFFF" />
        <path d="M26 20 L94 20 L60 54 Z" fill="#E0F2FE" stroke="#0066B3" strokeWidth="2.5" />
        <line x1="60" y1="54" x2="60" y2="70" stroke="#0066B3" strokeWidth="3" />
        <line x1="44" y1="70" x2="76" y2="70" stroke="#0066B3" strokeWidth="3" strokeLinecap="round" />
        <line x1="36" y1="12" x2="72" y2="42" stroke="#F37021" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="46" cy="21" r="6" fill="#10B981" />
        <circle cx="56" cy="29" r="6" fill="#059669" />
        <circle cx="65" cy="36" r="5" fill="#34D399" />
      </svg>
    );
  }
  if (index === 2) {
    return (
      <svg viewBox="0 0 120 76" className="h-full w-full">
        <rect width="120" height="76" fill="#FFFFFF" />
        <rect x="46" y="34" width="54" height="36" rx="6" fill="#1E293B" />
        <path d="M30 8 L58 34 L36 44 Z" fill="#F37021" />
        <path d="M33 14 L50 30" stroke="#FACC15" strokeWidth="3" />
        <circle cx="82" cy="22" r="6" fill="#0066B3" />
        <circle cx="24" cy="48" r="4" fill="#FACC15" />
        <circle cx="96" cy="54" r="4" fill="#F37021" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 120 76" className="h-full w-full">
      <rect width="120" height="76" fill="#FFFFFF" />
      <circle cx="60" cy="42" r="24" fill="#0066B3" />
      <ellipse cx="60" cy="42" rx="24" ry="10" fill="none" stroke="#FFFFFF" strokeWidth="2" />
      <ellipse cx="60" cy="42" rx="10" ry="24" fill="none" stroke="#FFFFFF" strokeWidth="2" />
      <path d="M18 32 Q42 12 72 28 T104 20" fill="none" stroke="#F37021" strokeWidth="3" strokeLinecap="round" />
      <circle cx="24" cy="20" r="4" fill="#FACC15" />
      <circle cx="96" cy="56" r="4" fill="#F37021" />
    </svg>
  );
}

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
        <span key={`${word}-${idx}`} className="inline-block overflow-hidden align-bottom">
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
  const servicesBoxRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);

  const [timelineIdx, setTimelineIdx] = useState(0);
  const [hoveredService, setHoveredService] = useState<number | null>(null);
  const [cursorVisible, setCursorVisible] = useState(false);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);

    // Slow inertia smooth scrolling synchronized with GSAP ScrollTrigger
    const lenis = new Lenis({
      lerp: 0.055,
      smoothWheel: true,
      wheelMultiplier: 0.65,
      touchMultiplier: 1.1,
    });

    lenis.on('scroll', ScrollTrigger.update);

    const onTick = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(onTick);
    gsap.ticker.lagSmoothing(0);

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

      // Scroll-triggered word-reveal (plays on scroll down, reverses on scroll up)
      rootRef.current?.querySelectorAll<HTMLElement>('[data-word-reveal="scroll"]').forEach((container) => {
        const words = container.querySelectorAll('.word-item');
        gsap.from(words, {
          yPercent: 115,
          opacity: 0,
          duration: 0.75,
          stagger: 0.045,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: container,
            start: 'top 88%',
            end: 'top 20%',
            toggleActions: 'play none none reverse',
          },
        });
      });

      // General block reveal (bidirectional)
      rootRef.current?.querySelectorAll<HTMLElement>('.reveal-up').forEach((el) => {
        gsap.from(el, {
          y: 36,
          opacity: 0,
          duration: 0.8,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: el,
            start: 'top 88%',
            toggleActions: 'play none none reverse',
          },
        });
      });

      // Stat cards stagger (bidirectional)
      gsap.from('.stat-card', {
        y: 32,
        opacity: 0,
        duration: 0.7,
        stagger: 0.12,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: '.stats-grid',
          start: 'top 85%',
          toggleActions: 'play none none reverse',
        },
      });
    }, rootRef);

    return () => {
      ctx.revert();
      gsap.ticker.remove(onTick);
      lenis.destroy();
    };
  }, []);

  // Cursor-following yellow circle in Services section
  useEffect(() => {
    const box = servicesBoxRef.current;
    const cursor = cursorRef.current;
    if (!box || !cursor) return;

    const handleMove = (e: MouseEvent) => {
      const rect = box.getBoundingClientRect();
      setCursorVisible(true);
      gsap.to(cursor, {
        x: e.clientX - rect.left - 48,
        y: e.clientY - rect.top - 48,
        duration: 0.16,
        ease: 'power3.out',
        overwrite: 'auto',
      });
    };

    box.addEventListener('mousemove', handleMove);
    return () => box.removeEventListener('mousemove', handleMove);
  }, []);

  const currentTimeline = TIMELINE_STEPS[timelineIdx];

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setSubscribed(true);
    setNewsletterEmail('');
  };

  return (
    <div ref={rootRef} className="min-h-screen bg-[#FAF9F7] text-[#0B0D12]">
      {/* 1. FULL-DARK HERO SECTION (Image 1) */}
      <section
        id="top"
        className="relative flex min-h-screen flex-col justify-center bg-[#0B0D12] px-3 py-4 text-white sm:px-6 sm:py-6"
      >
        <div className="relative mx-auto flex w-full max-w-[1440px] flex-1 flex-col justify-between rounded-[28px] border border-white/80 bg-[#0B0D12] px-5 pb-10 pt-0 sm:px-10 sm:pb-12">
          {/* Top White Notch Navbar */}
          <div className="mx-auto flex w-full max-w-2xl items-center justify-between rounded-b-2xl bg-white px-5 py-3 text-[#0B0D12] shadow-md">
            <a href="#top" className="flex items-center gap-2 text-xs font-semibold sm:text-sm">
              <span className="font-display font-bold">EventManager</span>
              <span className="text-black/25">|</span>
              <span className="font-medium text-[#F37021]">FPT Studio</span>
            </a>

            <nav className="hidden items-center gap-6 text-xs font-medium text-black/75 md:flex">
              <a href="#about" className="transition hover:text-[#F37021]">
                About
              </a>
              <a href="#featured" className="transition hover:text-[#F37021]">
                Why Us?
              </a>
              <a href="#contact" className="transition hover:text-[#F37021]">
                Contacts
              </a>
            </nav>

            <a
              href="#contact"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0B0D12] px-3.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#F37021]"
            >
              <span>Contact Us</span>
              <Phone className="h-3 w-3" />
            </a>
          </div>

          {/* Hero Centerpiece */}
          <div className="relative mt-8 flex-1 sm:mt-12">
            <p className="hero-fade text-[11px] font-semibold uppercase tracking-[0.22em] text-[#F37021]">
              FPT EVENT STUDIO
            </p>
            <h1 className="mt-2 font-display text-4xl font-bold tracking-tight text-white sm:text-6xl md:text-[80px] md:leading-[0.95]">
              <WordReveal text="EVENTMANAGER" immediate />
            </h1>

            <div className="hero-fade mt-4 flex justify-end">
              <p className="max-w-[230px] text-right text-[11px] font-medium uppercase leading-relaxed tracking-wider text-white/75">
                ORGANIZERS OF EMOTIONAL AND UNFORGETTABLE EVENTS
              </p>
            </div>

            {/* FPT Stage Illustration */}
            <div className="hero-fade relative mt-8 flex h-56 items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-[#121620] sm:h-64">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_28%_35%,rgba(243,112,33,0.3),transparent_50%),radial-gradient(circle_at_75%_65%,rgba(0,102,179,0.28),transparent_50%)]" />
              <div className="relative flex flex-wrap items-center justify-center gap-4 px-6">
                <div className="flex h-28 w-44 -rotate-3 flex-col justify-between rounded-2xl border border-white/15 bg-gradient-to-br from-[#F37021] to-[#C84B0F] p-4 shadow-lg sm:h-32 sm:w-52">
                  <Sparkles className="h-5 w-5 text-white/90" />
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-white/80">
                      FPT Campus Live
                    </div>
                    <div className="font-display text-base font-bold text-white">F-Camp &amp; Fest</div>
                  </div>
                </div>
                <div className="flex h-28 w-44 rotate-2 flex-col justify-between rounded-2xl border border-white/15 bg-gradient-to-br from-[#0066B3] to-[#004175] p-4 shadow-lg sm:h-32 sm:w-52">
                  <Globe className="h-5 w-5 text-white/90" />
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-white/80">
                      Club Ecosystem
                    </div>
                    <div className="font-display text-base font-bold text-white">50+ Active Clubs</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. WHITE BACKGROUND STATEMENT SECTION */}
      <section id="about" className="bg-[#FAF9F7] px-3 py-20 sm:px-6 sm:py-28">
        <div className="mx-auto max-w-[1440px]">
          <div className="font-display text-5xl font-bold uppercase leading-[0.96] tracking-tight text-[#0B0D12] sm:text-7xl md:text-8xl">
            <div className="text-left">
              <WordReveal text="ORGANIZERS OF" />
            </div>
            <div className="mt-1 text-center text-[#F37021]">
              <WordReveal text="EMOTIONAL" />
            </div>
            <div className="mt-1 text-left sm:pl-16">
              <WordReveal text="SUPER EVENTS" />
            </div>
          </div>

          <div className="reveal-up mt-12 flex justify-end">
            <p className="max-w-md text-base leading-relaxed text-black/70 sm:text-lg">
              We are a team of professionals creating unique events for FPT University &amp; student
              communities. Whether it is a tech summit, festival, or club showcase, we strive to make
              every moment unforgettable.
            </p>
          </div>
        </div>
      </section>

      {/* 3. FEATURED WORK */}
      <section id="featured" className="mx-auto max-w-[1440px] px-3 pb-24 sm:px-6">
        <h2 className="mb-8 font-display text-3xl font-bold uppercase tracking-tight sm:text-4xl">
          <WordReveal text="FEATURED WORK" />
        </h2>

        <div className="grid gap-6 md:grid-cols-12">
          <div className="reveal-up group relative overflow-hidden rounded-[24px] bg-[#F37021] p-6 text-white md:col-span-7">
            <div className="flex h-64 flex-col justify-between sm:h-72">
              <div className="inline-block w-fit rounded-xl bg-white px-3.5 py-2 text-xs font-bold uppercase tracking-wide text-[#0B0D12]">
                FPT HOLIDAY MAGIC FESTIVAL
              </div>
              <div className="flex items-end justify-between">
                <p className="max-w-xs text-sm text-white/90">
                  3,000+ students celebrating music, tech booths, and club performances on campus.
                </p>
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#0B0D12] transition group-hover:scale-110">
                  <ArrowUpRight className="h-5 w-5" />
                </span>
              </div>
            </div>
          </div>

          <div className="reveal-up flex flex-col justify-between gap-6 md:col-span-5">
            <div className="group relative overflow-hidden rounded-[24px] bg-[#FACC15] p-5 text-[#0B0D12]">
              <div className="flex h-36 flex-col justify-between">
                <div className="inline-block w-fit rounded-xl bg-white px-3 py-1.5 text-[11px] font-bold uppercase">
                  TEAMTREK: COLLECTIVE INSPIRATION
                </div>
                <div className="flex justify-end">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#0B0D12] transition group-hover:scale-110">
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </div>
              </div>
            </div>

            <div>
              <h3 className="font-display text-lg font-bold uppercase leading-snug">
                HOW WE TAKE YOUR CLUB TO THE NEXT LEVEL
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-black/65">
                From concept to live check-in, EventManager streamlines every workflow so organizers
                focus on creativity and student engagement.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-8 grid items-center gap-6 md:grid-cols-12">
          <div className="reveal-up md:col-span-4">
            <h3 className="font-display text-lg font-bold uppercase leading-snug">
              BUILT FOR CAMPUS SCALE &amp; PRECISION
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-black/65">
              Synchronized scheduling, mobile attendance, transport handover, and media consent
              approval in one unified platform.
            </p>
          </div>

          <div className="reveal-up group rounded-[24px] bg-[#FED7AA] p-5 md:col-span-4">
            <div className="flex h-48 flex-col justify-between">
              <div className="inline-block w-fit rounded-xl bg-white px-3 py-1.5 text-[11px] font-bold uppercase">
                INFLUENCE 360°: FPT CREATOR SUMMIT
              </div>
              <div className="flex justify-end">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#0B0D12] transition group-hover:scale-110">
                  <ArrowUpRight className="h-4 w-4" />
                </span>
              </div>
            </div>
          </div>

          <div className="reveal-up group rounded-[24px] bg-[#BAE6FD] p-5 md:col-span-4">
            <div className="flex h-48 flex-col justify-between">
              <div className="inline-block w-fit rounded-xl bg-white px-3 py-1.5 text-[11px] font-bold uppercase">
                INNOVATION SUMMIT: TECH &amp; PROGRESS
              </div>
              <div className="flex justify-end">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#0B0D12] transition group-hover:scale-110">
                  <ArrowUpRight className="h-4 w-4" />
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. DARK SERVICES / EVENT FUNCTIONS WITH CURSOR-FOLLOWING YELLOW CIRCLE (Images 2 & 3) */}
      <section className="bg-[#0B0D12] px-3 py-16 text-white sm:px-6 sm:py-24">
        <div
          ref={servicesBoxRef}
          onMouseEnter={() => setCursorVisible(true)}
          onMouseLeave={() => {
            setCursorVisible(false);
            setHoveredService(null);
          }}
          className="relative mx-auto max-w-[1440px] cursor-none overflow-hidden rounded-[28px] border border-white/80 bg-[#0B0D12] px-6 py-12 sm:px-12 sm:py-16 [&_*]:cursor-none"
        >
          {/* Floating Cursor Follower */}
          <div
            ref={cursorRef}
            className={`pointer-events-none absolute left-0 top-0 z-30 flex h-24 w-24 items-center justify-center rounded-full bg-[#FDE047] text-[#0B0D12] shadow-2xl transition-opacity duration-150 ${
              cursorVisible ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <ArrowUpRight className="h-8 w-8 stroke-[2.2]" />
          </div>

          <div className="space-y-6 sm:space-y-9">
            {SERVICES.map((srv, idx) => {
              const isActive = hoveredService === idx || (hoveredService === null && idx === 0);
              const rowLayout =
                idx === 0
                  ? 'justify-between'
                  : idx === 1
                    ? 'justify-end'
                    : idx === 2
                      ? 'justify-between md:pl-[4%] md:pr-[10%]'
                      : 'justify-end';

              return (
                <div
                  key={srv.label}
                  onMouseEnter={() => setHoveredService(idx)}
                  className={`flex items-center gap-4 sm:gap-8 ${rowLayout}`}
                >
                  {srv.align === 'right' && (
                    <div className="flex items-start gap-2.5 sm:gap-4">
                      <span className="pt-1 font-mono text-xs text-white/45 sm:text-sm">
                        {srv.num}
                      </span>
                      <div className="h-16 w-28 shrink-0 overflow-hidden rounded-2xl bg-white shadow-md sm:h-24 sm:w-44 lg:h-28 lg:w-52">
                        <ServiceThumb index={idx} />
                      </div>
                    </div>
                  )}

                  <div className="flex items-start gap-2.5 sm:gap-4">
                    {srv.align === 'left' && (
                      <span className="pt-1 font-mono text-xs text-white/45 sm:text-sm">
                        {srv.num}
                      </span>
                    )}
                    <span
                      className={`font-display text-[clamp(2.4rem,7vw,7.25rem)] font-normal leading-none tracking-tight transition-colors duration-200 ${
                        isActive ? 'text-white' : 'text-white/30'
                      }`}
                    >
                      {srv.label}
                    </span>
                  </div>

                  {srv.align === 'left' && (
                    <div className="h-16 w-28 shrink-0 overflow-hidden rounded-2xl bg-white shadow-md sm:h-24 sm:w-44 lg:h-28 lg:w-52">
                      <ServiceThumb index={idx} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. OUR TIMELINE */}
      <section id="timeline" className="mx-auto max-w-[1440px] px-3 py-20 sm:px-6">
        <div className="reveal-up mb-10 flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold uppercase tracking-tight sm:text-3xl">
            <WordReveal text="OUR TIMELINE" />
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setTimelineIdx((prev) => (prev - 1 + TIMELINE_STEPS.length) % TIMELINE_STEPS.length)
              }
              aria-label="Previous timeline step"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-black/15 bg-white transition hover:border-[#F37021] hover:text-[#F37021]"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setTimelineIdx((prev) => (prev + 1) % TIMELINE_STEPS.length)}
              aria-label="Next timeline step"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-black/15 bg-white transition hover:border-[#F37021] hover:text-[#F37021]"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="reveal-up grid gap-6 md:grid-cols-12">
          <div className="flex flex-col justify-between rounded-[24px] bg-[#FACC15] p-6 md:col-span-3">
            <div className="font-mono text-xs font-bold uppercase tracking-widest text-black/60">
              STEP {currentTimeline.step}
            </div>
            <div className="mt-10">
              <h3 className="font-display text-base font-bold uppercase">
                {currentTimeline.title}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-black/75">{currentTimeline.desc}</p>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-[#F37021] via-[#EA580C] to-[#0066B3] p-8 text-white md:col-span-6">
            <div className="flex h-full min-h-[220px] flex-col justify-between">
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur-xs">
                <Sparkles className="h-3.5 w-3.5" /> FPT Storytelling Flow
              </span>
              <p className="font-display text-2xl font-bold leading-snug sm:text-3xl">
                Every campus milestone crafted with precision, energy, and heart.
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-[24px] bg-[#0B0D12] p-6 text-white md:col-span-3">
            <div>
              <h3 className="font-display text-sm font-bold uppercase leading-snug text-[#F37021]">
                {currentTimeline.cardTitle}
              </h3>
              <p className="mt-3 text-xs leading-relaxed text-white/70">
                {currentTimeline.cardDesc}
              </p>
            </div>
            <a
              href="#contact"
              className="mt-6 inline-flex w-fit items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#0B0D12] transition hover:bg-[#F37021] hover:text-white"
            >
              <span>Meet the Team</span>
              <Phone className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </section>

      {/* 6. CREATING MOMENTS STATEMENT + 3 STAT CARDS */}
      <section className="mx-auto max-w-[1440px] px-3 pb-20 sm:px-6">
        <div className="py-10 text-center">
          <h2 className="font-display text-3xl font-bold uppercase leading-[1.08] tracking-tight sm:text-5xl md:text-6xl">
            <WordReveal text="CREATING" />{' '}
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#F37021] align-middle text-sm text-white sm:h-12 sm:w-12">
              ★
            </span>{' '}
            <WordReveal text="MOMENTS THAT LEAVE" />
            <br />
            <WordReveal text="A MARK IN MEMORY" />{' '}
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#0066B3] align-middle text-sm text-white sm:h-12 sm:w-12">
              ✦
            </span>
          </h2>
        </div>

        <div className="stats-grid mt-8 grid gap-6 md:grid-cols-3">
          <div className="stat-card overflow-hidden rounded-[24px] border border-black/10 bg-[#0B0D12]">
            <div className="px-5 py-3">
              <span className="inline-block rounded-full border border-white/25 px-3 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">
                BLOG
              </span>
            </div>
            <div className="flex h-48 flex-col justify-between rounded-t-[20px] bg-[#0066B3] p-6 text-white">
              <p className="text-xs leading-relaxed text-white/90">
                Stories, recaps, and behind-the-scenes from FPT University student clubs.
              </p>
              <div className="flex items-end justify-between">
                <span className="font-display text-lg font-bold uppercase leading-tight">
                  OUR LATEST
                  <br />
                  ARTICLES
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#0B0D12]">
                  <ArrowRight className="h-4 w-4" />
                </span>
              </div>
            </div>
          </div>

          <div className="stat-card overflow-hidden rounded-[24px] border border-black/10 bg-[#0B0D12]">
            <div className="px-5 py-3">
              <span className="inline-block rounded-full border border-white/25 px-3 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">
                SUCCESS
              </span>
            </div>
            <div className="flex h-48 flex-col justify-between rounded-t-[20px] bg-[#FACC15] p-6 text-[#0B0D12]">
              <div className="text-xs font-bold uppercase tracking-wider text-black/70">
                CLOSED PROJECT
              </div>
              <div className="font-display text-6xl font-bold tracking-tight">304</div>
            </div>
          </div>

          <div className="stat-card overflow-hidden rounded-[24px] border border-black/10 bg-[#0B0D12]">
            <div className="px-5 py-3">
              <span className="inline-block rounded-full border border-white/25 px-3 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">
                CONFIDENCE
              </span>
            </div>
            <div className="flex h-48 flex-col justify-between rounded-t-[20px] bg-[#FDBA74] p-6 text-[#0B0D12]">
              <div className="flex items-start gap-1 font-display text-5xl font-bold tracking-tight">
                <span>4.9</span>
                <Star className="mt-1 h-6 w-6 fill-[#0B0D12]" />
              </div>
              <div className="text-xs font-bold uppercase leading-snug text-black/80">
                OUR RATING ON THE
                <br />
                GOOGLE REVIEWS
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. FOOTER (WITHOUT "Want to start a project...") */}
      <footer id="contact" className="mx-auto max-w-[1440px] px-3 pb-8 sm:px-6">
        <div className="rounded-[28px] bg-[#0B0D12] px-6 py-12 text-white sm:px-12 sm:py-16">
          <div className="text-center">
            <div className="font-display text-4xl font-bold tracking-tight text-white sm:text-7xl md:text-8xl">
              <WordReveal text="EVENTMANAGER" />
            </div>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-7 text-center">
              <div className="text-xs font-semibold uppercase tracking-wider text-white/70">
                FOLLOW US ON SOCIAL NETWORKS
              </div>
              <div className="mt-5 flex items-center justify-center gap-3">
                <a
                  href="#contact"
                  aria-label="Instagram"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#0B0D12] transition hover:bg-[#F37021] hover:text-white"
                >
                  <Instagram className="h-4 w-4" />
                </a>
                <a
                  href="#contact"
                  aria-label="YouTube"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#0B0D12] transition hover:bg-[#F37021] hover:text-white"
                >
                  <Youtube className="h-4 w-4" />
                </a>
                <a
                  href="#contact"
                  aria-label="Website"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#0B0D12] transition hover:bg-[#F37021] hover:text-white"
                >
                  <Globe className="h-4 w-4" />
                </a>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-7 text-center">
              <div className="text-xs font-semibold uppercase tracking-wider text-white/70">
                CONTACT US
              </div>
              <div className="mt-4 space-y-1">
                <a
                  href="mailto:eventmanager@fpt.edu.vn"
                  className="block text-base font-semibold text-white transition hover:text-[#F37021]"
                >
                  eventmanager@fpt.edu.vn
                </a>
                <a
                  href="tel:+842873005588"
                  className="block text-sm font-medium text-white/80 transition hover:text-[#F37021]"
                >
                  +84 28 7300 5588
                </a>
              </div>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-start justify-between gap-6 border-t border-white/10 pt-8 md:flex-row md:items-center">
            <form
              onSubmit={handleSubscribe}
              className="flex w-full max-w-sm items-center justify-between rounded-full bg-white px-4 py-2 text-[#0B0D12]"
            >
              <input
                type="email"
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder={subscribed ? 'Subscribed! Thank you.' : 'Subscribe to our newsletter'}
                className="w-full bg-transparent text-xs outline-none placeholder:text-black/45"
              />
              <button
                type="submit"
                aria-label="Subscribe"
                className="ml-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0B0D12] text-white transition hover:bg-[#F37021]"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </form>

            <div className="text-xs leading-relaxed text-white/60 md:text-right">
              <div>Lot E2a-7, D1 Street, Saigon Hi-Tech Park</div>
              <div>Long Thanh My, Thu Duc City, Ho Chi Minh City</div>
              <div>FPT University Campus • EventManager</div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
