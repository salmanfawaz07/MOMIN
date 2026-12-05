'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  BarChart3,
  Bookmark,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  HeartHandshake,
  MapPin,
  MoonStar,
  Pause,
  Play,
  Sprout,
  Users,
} from 'lucide-react';
import { Wordmark } from './brand';
import { cn } from '@/lib/utils';

export interface Slide {
  position: number;
  label: string;
  heading: string;
  description: string;
  background_image_url: string;
}

const BACKGROUNDS = [
  '/images/landing/sunrise-mountains.jpg',
  '/images/landing/forest-rays.jpg',
  '/images/landing/modern-architecture.jpg',
  '/images/landing/starry-night.jpg',
];
const INTERVAL = 8000;

const features = (items: string[]) => (
  <ul className="mt-6 grid gap-3 sm:grid-cols-3">
    {items.map((item) => (
      <li key={item} className="flex items-center gap-2.5 text-sm text-current/75">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current/20"><Check className="h-3 w-3" /></span>
        {item}
      </li>
    ))}
  </ul>
);

function SectionHeading({ eyebrow, title, description, light = false }: { eyebrow: string; title: string; description: string; light?: boolean }) {
  return (
    <div className={cn('max-w-2xl', light ? 'text-[#F4EFE7]' : 'text-[#102B23]')}>
      <p className={cn('eyebrow', light ? 'text-[#E7E0D2]/70' : 'text-[#536858]')}>{eyebrow}</p>
      <h2 className="mt-4 font-serif text-[clamp(2.5rem,6vw,5.25rem)] font-medium leading-[0.98] tracking-[-0.035em]">{title}</h2>
      <p className={cn('mt-5 max-w-xl text-base leading-7 sm:text-lg', light ? 'text-[#E7E0D2]/78' : 'text-[#536858]')}>{description}</p>
    </div>
  );
}

export function Landing({ slides, signedIn, isAdmin }: { slides: Slide[]; signedIn: boolean; isAdmin: boolean }) {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [reduced, setReduced] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => { setReduced(mq.matches); if (mq.matches) setPlaying(false); };
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!playing || reduced) return;
    const timer = window.setTimeout(() => setI((value) => (value + 1) % 4), INTERVAL);
    return () => window.clearTimeout(timer);
  }, [i, playing, reduced]);

  useEffect(() => {
    const elements = document.querySelectorAll<HTMLElement>('[data-reveal]');
    if (reduced) {
      elements.forEach((element) => element.classList.add('is-visible'));
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.14 });
    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [reduced]);

  const go = useCallback((value: number) => {
    setI(((value % 4) + 4) % 4);
    setPlaying(false);
  }, []);
  const by = new Map(slides.map((slide) => [slide.position, slide]));

  return (
    <main className="overflow-hidden bg-[#102B23] text-[#E7E0D2]">
      <section id="hero" className="relative min-h-[100dvh] overflow-hidden" aria-label="MOMIN introduction">
        {BACKGROUNDS.map((fallback, index) => {
          const slide = by.get(index + 1);
          const image = slide?.background_image_url || fallback;
          return (
            <div key={index} aria-hidden className={cn('absolute inset-0 transition-opacity duration-[1200ms]', i === index ? 'opacity-100' : 'opacity-0')}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image} alt="" className={cn('absolute inset-0 h-full w-full object-cover transition-transform duration-[12000ms]', i === index ? 'scale-105' : 'scale-100')} />
              <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(16,43,35,.92)_0%,rgba(16,43,35,.66)_50%,rgba(16,43,35,.18)_100%),linear-gradient(0deg,rgba(16,43,35,.78),transparent_55%)]" />
              <div className="absolute inset-0 opacity-30 [background-image:linear-gradient(rgba(231,224,210,.08)_1px,transparent_1px),linear-gradient(90deg,rgba(231,224,210,.08)_1px,transparent_1px)] [background-size:64px_64px] [mask-image:linear-gradient(to_right,black,transparent_75%)]" />
            </div>
          );
        })}

        <header className="safe-t absolute inset-x-0 top-0 z-30 px-4 pt-4 sm:px-8 sm:pt-6">
          <div className="mx-auto flex max-w-7xl items-center justify-between rounded-2xl border border-[#E7E0D2]/15 bg-[#102B23]/40 px-4 py-3 shadow-[0_16px_50px_rgba(0,0,0,.16)] backdrop-blur-2xl sm:px-6">
            <Wordmark className="text-[#E7E0D2]" />
            <nav aria-label="Public navigation" className="flex items-center gap-1.5">
              {signedIn ? (
                <Link href="/home" className="inline-flex h-10 items-center rounded-xl border border-[#E7E0D2]/20 bg-[#E7E0D2]/10 px-4 text-sm font-medium text-[#F4EFE7] transition hover:bg-[#E7E0D2]/20">Open app</Link>
              ) : (
                <>
                  <Link href="/login" className="hidden h-10 items-center rounded-xl px-4 text-sm text-[#E7E0D2]/80 transition hover:text-white sm:inline-flex">Login</Link>
                  <Link href="/register" className="inline-flex h-10 items-center rounded-xl bg-[#E7E0D2] px-4 text-sm font-semibold text-[#102B23] transition hover:bg-white sm:px-5">Sign up</Link>
                </>
              )}
            </nav>
          </div>
        </header>

        <div
          className="relative z-10 mx-auto flex min-h-[100dvh] max-w-7xl items-end px-4 pb-28 pt-28 sm:px-8 sm:pb-32 md:items-center md:pb-20"
          onTouchStart={(event) => { touch.current = { x: event.touches[0].clientX, y: event.touches[0].clientY }; }}
          onTouchEnd={(event) => {
            const start = touch.current;
            touch.current = null;
            if (!start) return;
            const dx = event.changedTouches[0].clientX - start.x;
            const dy = event.changedTouches[0].clientY - start.y;
            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(i + (dx < 0 ? 1 : -1));
          }}
        >
          <div className="relative w-full max-w-3xl md:mx-8">
            {[0, 1, 2, 3].map((index) => {
              const slide = by.get(index + 1);
              const active = i === index;
              return (
                <section key={index} aria-hidden={!active} className={cn('w-full transition-all duration-[900ms]', active ? 'relative translate-y-0 opacity-100' : 'pointer-events-none absolute inset-x-0 bottom-0 translate-y-3 opacity-0')}>
                  <p className="mb-5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#E7E0D2]/70">{slide?.label || 'A life of purpose'}</p>
                  <h1 className="max-w-3xl font-serif text-[clamp(3.25rem,8vw,7.25rem)] font-medium leading-[0.88] tracking-[-0.045em] text-[#F7F2E8]">
                    {slide?.heading || 'Become better. Live with purpose.'}
                  </h1>
                  <p className="mt-6 max-w-xl text-base leading-7 text-[#E7E0D2]/82 sm:text-lg">
                    {slide?.description || 'A meaningful life is built through sincere intentions and consistent actions. MOMIN brings habits, personal growth and Deen together in one thoughtful space.'}
                  </p>
                  {index === 0 && (
                    <>
                      <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#E7E0D2]/75 sm:text-sm">
                        {['Build meaningful daily habits', 'Explore authentic Islamic practices', 'Track your personal progress'].map((item) => (
                          <li key={item} className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-[#9B7843]" />{item}</li>
                        ))}
                      </ul>
                      <div className="mt-8 flex flex-wrap gap-3">
                        <Link href={signedIn ? '/home' : '/register'} className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#E7E0D2] px-5 text-sm font-semibold text-[#102B23] transition hover:-translate-y-0.5 hover:bg-white">Begin your journey <ArrowRight className="h-4 w-4" /></Link>
                        <a href="#habits" className="inline-flex h-12 items-center rounded-xl border border-[#E7E0D2]/25 bg-[#102B23]/20 px-5 text-sm font-medium text-[#E7E0D2] backdrop-blur-md transition hover:bg-[#E7E0D2]/10">Discover MOMIN</a>
                      </div>
                    </>
                  )}
                  {isAdmin && active && <Link href="/admin/content" className="mt-6 inline-flex text-xs text-[#E7E0D2]/70 underline underline-offset-4">Edit slide content</Link>}
                </section>
              );
            })}
          </div>
        </div>

        <div className="safe-b absolute inset-x-0 bottom-0 z-20 px-4 pb-4 sm:px-8 sm:pb-6">
          <div className="mx-auto flex max-w-7xl items-center justify-between rounded-2xl border border-[#E7E0D2]/15 bg-[#102B23]/50 px-3 py-2.5 backdrop-blur-2xl sm:px-5">
            <div className="flex items-center gap-2">
              <button onClick={() => go(i - 1)} aria-label="Previous slide" className="rounded-lg p-2 text-[#E7E0D2]/70 hover:bg-[#E7E0D2]/10 hover:text-white"><ChevronLeft className="h-4 w-4" /></button>
              {[0, 1, 2, 3].map((index) => (
                <button key={index} role="tab" aria-selected={i === index} aria-label={`Slide ${index + 1}`} onClick={() => go(index)} className="flex h-8 w-7 items-center sm:w-9">
                  <span className={cn('h-0.5 w-full rounded-full transition-all', i === index ? 'bg-[#E7E0D2]' : 'bg-[#E7E0D2]/25')} />
                </button>
              ))}
              <button onClick={() => go(i + 1)} aria-label="Next slide" className="rounded-lg p-2 text-[#E7E0D2]/70 hover:bg-[#E7E0D2]/10 hover:text-white"><ChevronRight className="h-4 w-4" /></button>
            </div>
            {!reduced && <button onClick={() => setPlaying((value) => !value)} aria-label={playing ? 'Pause automatic slides' : 'Play automatic slides'} className="rounded-lg p-2 text-[#E7E0D2]/70 hover:bg-[#E7E0D2]/10 hover:text-white">{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</button>}
          </div>
        </div>
      </section>

      <section id="habits" className="relative min-h-[760px] bg-[#E7E0D2] py-24 text-[#102B23] sm:py-32">
        <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 sm:px-8 lg:grid-cols-[0.82fr_1.18fr]">
          <div data-reveal className="reveal-ready">
            <SectionHeading eyebrow="01 · Habits" title="Your days shape your life." description="Meaningful change begins with small actions repeated consistently. Create routines, set goals and build habits that support the person you want to become." />
            {features(['Daily habits', 'Goals by period', 'Streak tracking'])}
            <Link href={signedIn ? '/habits' : '/register'} className="mt-8 inline-flex h-12 items-center gap-2 rounded-xl bg-[#102B23] px-5 text-sm font-semibold text-[#E7E0D2] transition hover:-translate-y-0.5 hover:bg-[#1A3A30]">Build better habits <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div data-reveal className="reveal-ready relative min-h-[430px] rounded-[2rem] border border-[#102B23]/10 bg-[linear-gradient(145deg,#F5F1E7,#D3CBB9)] p-5 shadow-[0_30px_80px_rgba(16,43,35,.12)] sm:p-8">
            <div className="absolute inset-5 rounded-[1.5rem] border border-[#102B23]/5 [background-image:radial-gradient(#102B23_0.7px,transparent_0.7px)] [background-size:18px_18px] opacity-35" />
            <div className="relative ml-auto max-w-md rounded-2xl border border-[#102B23]/10 bg-[#F8F5EC]/90 p-5 shadow-xl backdrop-blur-xl">
              <div className="flex items-center justify-between"><p className="text-sm font-semibold">Today</p><span className="text-xs text-[#536858]">4 of 6</span></div>
              <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[#102B23]/10"><div className="h-full w-[67%] rounded-full bg-[#9B7843]" /></div>
              {['Morning Qur’an', 'Fajr Salah', 'Evening walk', 'Read for 20 minutes'].map((name, index) => (
                <div key={name} className="mt-3 flex items-center gap-3 rounded-xl border border-[#102B23]/8 bg-white/45 p-3">
                  <span className={cn('flex h-7 w-7 items-center justify-center rounded-full', index < 2 ? 'bg-[#102B23] text-[#E7E0D2]' : 'border border-[#102B23]/15')}>{index < 2 && <Check className="h-3.5 w-3.5" />}</span>
                  <span className="text-sm">{name}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="sunnah" className="relative min-h-[720px] bg-[#536858] py-24 sm:py-32">
        <div className="absolute inset-0 opacity-20 [background-image:linear-gradient(30deg,rgba(231,224,210,.18)_12%,transparent_12.5%,transparent_87%,rgba(231,224,210,.18)_87.5%),linear-gradient(150deg,rgba(231,224,210,.18)_12%,transparent_12.5%,transparent_87%,rgba(231,224,210,.18)_87.5%)] [background-size:80px_140px]" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 sm:px-8 lg:grid-cols-2">
          <div data-reveal className="reveal-ready min-h-[420px] overflow-hidden rounded-[2rem] border border-[#E7E0D2]/15 bg-[#102B23]/20 shadow-2xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/landing/forest-rays.jpg" alt="Light moving through a peaceful forest" className="h-full min-h-[420px] w-full object-cover opacity-75" />
          </div>
          <div data-reveal className="reveal-ready">
            <SectionHeading light eyebrow="02 · Sunnah" title="Let the Sunnah shape your life." description="Discover everyday practices from the life and teachings of Prophet Muhammad ﷺ. Learn their meanings and understand their authentic sources." />
            {features(['Everyday practices', 'Clear explanations', 'Source references'])}
            <Link href={signedIn ? '/sunnah' : '/register'} className="mt-8 inline-flex h-12 items-center gap-2 rounded-xl border border-[#E7E0D2]/25 bg-[#E7E0D2]/10 px-5 text-sm font-semibold text-[#E7E0D2] backdrop-blur-md transition hover:-translate-y-0.5 hover:bg-[#E7E0D2]/15">Explore the Sunnah <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </div>
      </section>

      <section id="deen" className="bg-[#F2EEE3] py-24 text-[#102B23] sm:py-32">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div data-reveal className="reveal-ready">
            <SectionHeading eyebrow="03 · Deen" title="Never stop learning your Deen." description="Build a thoughtful daily practice with Sunnah, remembrance and supplication." />
          </div>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {[
              { icon: MoonStar, title: 'SUNNAH', text: 'Discover the teachings and everyday practices of Prophet Muhammad ﷺ.', className: 'bg-[#102B23] text-[#E7E0D2]' },
              { icon: Bookmark, title: 'DHIKR', text: 'Explore morning and evening adhkar with Arabic, transliteration and translation.', className: 'bg-[#C9C7B5] text-[#102B23]' },
              { icon: HeartHandshake, title: 'DUA', text: 'Discover everyday supplications with translations and source references.', className: 'border border-[#9B7843]/30 bg-[#E5D9BD] text-[#102B23]' },
            ].map(({ icon: Icon, title, text, className }, index) => (
              <article key={title} data-reveal className={cn('reveal-ready group min-h-[320px] rounded-[1.75rem] p-7 shadow-[0_18px_50px_rgba(16,43,35,.07)] transition duration-500 hover:-translate-y-2', className)} style={{ transitionDelay: `${index * 90}ms` }}>
                <span className="flex h-12 w-12 items-center justify-center rounded-full border border-current/20"><Icon className="h-5 w-5" /></span>
                <h3 className="mt-12 font-serif text-4xl tracking-tight">{title}</h3>
                <p className="mt-4 max-w-xs text-sm leading-7 text-current/70">{text}</p>
              </article>
            ))}
          </div>
          <Link href={signedIn ? '/sunnah' : '/register'} className="mt-8 inline-flex h-12 items-center gap-2 rounded-xl bg-[#102B23] px-5 text-sm font-semibold text-[#E7E0D2] transition hover:-translate-y-0.5">Explore Deen <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </section>

      <section id="salah" className="relative min-h-[760px] overflow-hidden bg-[#102B23] py-24 sm:py-32">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/landing/modern-architecture.jpg" alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover opacity-25" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_75%_35%,rgba(155,120,67,.28),transparent_28%),linear-gradient(90deg,#102B23_0%,rgba(16,43,35,.86)_52%,rgba(16,43,35,.35)_100%)]" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-5 sm:px-8 lg:grid-cols-[0.9fr_1.1fr]">
          <div data-reveal className="reveal-ready">
            <SectionHeading light eyebrow="04 · Salah" title="Let your day be guided by Salah." description="Keep your daily routine connected to the five daily prayers with location-based schedules, reminders and personal tracking." />
            {features(['Local prayer times', 'Five daily Salah', 'Reminders and tracking'])}
            <Link href={signedIn ? '/settings/prayer' : '/register'} className="mt-8 inline-flex h-12 items-center gap-2 rounded-xl bg-[#E7E0D2] px-5 text-sm font-semibold text-[#102B23] transition hover:-translate-y-0.5">Stay connected with Salah <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div data-reveal className="reveal-ready rounded-[2rem] border border-[#E7E0D2]/15 bg-[#102B23]/55 p-5 shadow-2xl backdrop-blur-2xl sm:p-8">
            <div className="flex items-center justify-between"><div><p className="eyebrow text-[#E7E0D2]/60">Your location</p><p className="mt-1 flex items-center gap-2 text-sm"><MapPin className="h-4 w-4 text-[#9B7843]" />Prayer schedule</p></div><CalendarDays className="h-5 w-5 text-[#E7E0D2]/70" /></div>
            <div className="mt-7 grid grid-cols-5 gap-2">
              {['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'].map((name, index) => (
                <div key={name} className={cn('rounded-xl border px-2 py-4 text-center', index === 2 ? 'border-[#9B7843]/60 bg-[#9B7843]/15' : 'border-[#E7E0D2]/10 bg-[#E7E0D2]/5')}>
                  <p className="text-[10px] uppercase text-[#E7E0D2]/60 sm:text-xs">{name}</p><p className="mt-3 font-serif text-lg sm:text-2xl">{['05:12', '12:28', '15:51', '18:02', '19:24'][index]}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="progress" className="bg-[#DAD6C8] py-24 text-[#102B23] sm:py-32">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="grid items-end gap-8 lg:grid-cols-2">
            <div data-reveal className="reveal-ready"><SectionHeading eyebrow="05 · Personal progress" title="Every good step matters." description="Understand your consistency and celebrate the progress you make across habits, goals and personal milestones." /></div>
            <div data-reveal className="reveal-ready lg:justify-self-end"><Link href={signedIn ? '/insights' : '/register'} className="inline-flex h-12 items-center gap-2 rounded-xl border border-[#102B23]/15 bg-[#F4F0E4] px-5 text-sm font-semibold transition hover:-translate-y-0.5">Discover your progress <ArrowRight className="h-4 w-4" /></Link></div>
          </div>
          {features(['Progress insights', 'Goals and streaks', 'Earned achievements'])}
          <div className="mt-12 grid gap-4 md:grid-cols-[1.4fr_.6fr]">
            <div data-reveal className="reveal-ready card border-[#102B23]/10 bg-[#F5F1E7]/80 p-6">
              <div className="flex items-center justify-between"><p className="eyebrow text-[#536858]">Completion trend</p><BarChart3 className="h-5 w-5 text-[#9B7843]" /></div>
              <div className="mt-8 flex h-48 items-end gap-2 sm:gap-4">{[38, 48, 44, 62, 57, 74, 82, 68, 88, 76, 92, 84].map((height, index) => <div key={index} className="flex-1 rounded-t-md bg-[#102B23]/10"><div className="w-full rounded-t-md bg-[#536858]" style={{ height: `${height}%` }} /></div>)}</div>
            </div>
            <div data-reveal className="reveal-ready grid grid-cols-2 gap-3 md:grid-cols-1">
              {[{ Icon: Award, title: '12 milestones', text: 'Earned' }, { Icon: Sprout, title: '21 day streak', text: 'Personal activity' }].map(({ Icon, title, text }) => (
                <div key={title} className="rounded-2xl border border-[#102B23]/10 bg-[#F5F1E7]/80 p-5"><Icon className="h-5 w-5 text-[#9B7843]" /><p className="mt-5 font-serif text-2xl">{title}</p><p className="mt-1 text-xs text-[#536858]">{text}</p></div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="community" className="bg-[#536858] py-24 text-[#E7E0D2] sm:py-32">
        <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-5 sm:px-8 lg:grid-cols-2">
          <div data-reveal className="reveal-ready">
            <SectionHeading light eyebrow="06 · Community" title="Grow in goodness, together." description="Connect with people who value learning, personal growth and meaningful actions. Share beneficial experiences and encourage one another." />
            {features(['Meaningful posts', 'Discover people', 'Positive connections'])}
            <Link href={signedIn ? '/community' : '/register'} className="mt-8 inline-flex h-12 items-center gap-2 rounded-xl bg-[#E7E0D2] px-5 text-sm font-semibold text-[#102B23] transition hover:-translate-y-0.5">Discover the community <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div data-reveal className="reveal-ready relative min-h-[440px]">
            <div className="absolute right-0 top-0 w-[84%] rounded-2xl border border-[#E7E0D2]/15 bg-[#102B23]/35 p-5 backdrop-blur-xl">
              <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E7E0D2] font-serif text-[#102B23]">A</span><div><p className="text-sm font-semibold">Aisha</p><p className="text-xs text-[#E7E0D2]/60">Shared a reflection</p></div></div>
              <p className="mt-5 text-sm leading-7 text-[#E7E0D2]/80">A small morning routine has made my day feel calmer and more intentional.</p>
            </div>
            <div className="absolute bottom-0 left-0 w-[72%] rounded-2xl border border-[#E7E0D2]/15 bg-[#E7E0D2]/10 p-5 shadow-2xl backdrop-blur-xl">
              <div className="flex items-center gap-2"><Users className="h-4 w-4 text-[#9B7843]" /><p className="text-sm font-semibold">People growing together</p></div>
              <div className="mt-5 flex -space-x-2">{['M', 'R', 'S', 'Z'].map((letter) => <span key={letter} className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#536858] bg-[#102B23] font-serif">{letter}</span>)}</div>
            </div>
          </div>
        </div>
      </section>

      <section className="relative flex min-h-[620px] items-center overflow-hidden bg-[#102B23] py-24">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/landing/starry-night.jpg" alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover opacity-30" />
        <div className="absolute inset-0 bg-[linear-gradient(0deg,rgba(16,43,35,.72),rgba(16,43,35,.35)),radial-gradient(circle_at_50%_30%,rgba(155,120,67,.22),transparent_32%)]" />
        <div data-reveal className="reveal-ready relative mx-auto max-w-5xl px-5 text-center sm:px-8">
          <p className="eyebrow text-[#E7E0D2]/60">Your next step</p>
          <h2 className="mt-5 font-serif text-[clamp(3.25rem,8vw,7rem)] leading-[0.92] tracking-[-0.04em] text-[#F7F2E8]">You do not have to be perfect to begin.</h2>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-7 text-[#E7E0D2]/78 sm:text-lg">Start where you are. Build better habits, learn your Deen and take meaningful steps towards an intentional life.</p>
          <Link href={signedIn ? '/home' : '/register'} className="mt-9 inline-flex h-14 items-center gap-2 rounded-xl bg-[#E7E0D2] px-6 text-sm font-semibold text-[#102B23] transition hover:-translate-y-0.5 hover:bg-white">Create your free account <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </section>

      <footer className="border-t border-[#E7E0D2]/10 bg-[#102B23] px-5 py-8 sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div><Wordmark className="text-[#E7E0D2]" /><p className="mt-2 text-xs text-[#E7E0D2]/55">Faith with sincerity. Growth through action. A life of purpose.</p></div>
          <div className="flex items-center gap-5 text-xs text-[#E7E0D2]/65"><span>© {new Date().getFullYear()} MOMIN</span><Link href="/terms" className="hover:text-[#E7E0D2]">Terms</Link><Link href="/privacy" className="hover:text-[#E7E0D2]">Privacy</Link></div>
        </div>
      </footer>
    </main>
  );
}
