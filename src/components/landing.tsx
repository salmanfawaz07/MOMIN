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
import { GeometricDivider, GoldSectionHeading, IslamicArchFrame, IslamicPatternBackground, OrnamentalBorder } from './islamic-design';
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

function SectionHeading({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return (
    <div className="max-w-2xl text-[#F5EEE8]">
      <p className="eyebrow text-[#E8D5BD]/80">{eyebrow}</p>
      <GeometricDivider className="mt-4 justify-start" />
      <h2 className="mt-4 font-serif text-[clamp(2.5rem,6vw,5.25rem)] font-medium leading-[0.98] tracking-[-0.035em]">{title}</h2>
      <p className="mt-5 max-w-xl text-base leading-7 text-[#E8D5BD]/80 sm:text-lg">{description}</p>
    </div>
  );
}

export function Landing({ slides, signedIn, isAdmin, memberCount }: { slides: Slide[]; signedIn: boolean; isAdmin: boolean; memberCount: number }) {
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
    <main className="overflow-hidden bg-[#0B090A] text-[#F5EEE8]">
      <section id="hero" className="relative min-h-[100dvh] overflow-hidden" aria-label="MOMIN introduction">
        {BACKGROUNDS.map((fallback, index) => {
          const slide = by.get(index + 1);
          const image = slide?.background_image_url || fallback;
          return (
            <div key={index} aria-hidden className={cn('absolute inset-0 transition-opacity duration-[1200ms]', i === index ? 'opacity-100' : 'opacity-0')}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image} alt="" className={cn('absolute inset-0 h-full w-full object-cover transition-transform duration-[12000ms] [filter:sepia(.32)_saturate(.62)_hue-rotate(330deg)_brightness(.72)]', i === index ? 'scale-105' : 'scale-100')} />
              <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(11,9,10,.94)_0%,rgba(11,9,10,.78)_50%,rgba(11,9,10,.5)_100%),linear-gradient(0deg,rgba(11,9,10,.82),transparent_55%)]" />
              <div className="absolute inset-0 opacity-30 [background-image:linear-gradient(rgba(232,213,189,.08)_1px,transparent_1px),linear-gradient(90deg,rgba(232,213,189,.08)_1px,transparent_1px)] [background-size:64px_64px] [mask-image:linear-gradient(to_right,black,transparent_75%)]" />
            </div>
          );
        })}
        <IslamicPatternBackground aria-hidden className="pointer-events-none absolute inset-0 z-[1] opacity-35 [mask-image:linear-gradient(90deg,black,transparent_88%)]" />
        <OrnamentalBorder className="absolute inset-2 z-[2] opacity-60 sm:inset-4" />
        <div aria-hidden className="pointer-events-none absolute right-[8%] top-[15%] z-[2] hidden h-[72%] w-[25%] max-w-[360px] opacity-70 lg:block">
          <IslamicArchFrame className="flex h-full items-center justify-center bg-[#0B090A]/25">
            <span className="font-serif text-5xl text-[#E8D5BD]/70">مُؤْمِن</span>
          </IslamicArchFrame>
        </div>

        <header className="safe-t absolute inset-x-0 top-0 z-30 px-4 pt-4 sm:px-8 sm:pt-6">
          <div className="mx-auto flex max-w-7xl items-center justify-between rounded-2xl border border-[#B99A62]/25 bg-[#0B090A]/90 px-4 py-3 shadow-[0_16px_50px_rgba(0,0,0,.4)] sm:px-6">
            <Wordmark className="text-[#F5EEE8]" />
            <nav aria-label="Public navigation" className="flex items-center gap-1.5">
              {signedIn ? (
                <Link href="/home" className="inline-flex h-10 items-center rounded-xl border border-[#F5EEE8]/20 bg-[#F5EEE8]/10 px-4 text-sm font-medium text-[#F5EEE8] transition hover:bg-[#F5EEE8]/20">Open app</Link>
              ) : (
                <>
                  <Link href="/login" className="hidden h-10 items-center rounded-xl px-4 text-sm text-[#F5EEE8]/80 transition hover:text-white sm:inline-flex">Login</Link>
                  <Link href="/register" className="inline-flex h-10 items-center rounded-xl bg-[#F5EEE8] px-4 text-sm font-semibold text-[#0B090A] transition hover:bg-white sm:px-5">Sign up</Link>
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
                  <p className="mb-5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#F5EEE8]/70">{slide?.label || 'A life of purpose'}</p>
                  <h1 className="max-w-3xl font-serif text-[clamp(3.25rem,8vw,7.25rem)] font-medium leading-[0.88] tracking-[-0.045em] text-[#F5EEE8]">
                    {slide?.heading || 'Become better. Live with purpose.'}
                  </h1>
                  <p className="mt-6 max-w-xl text-base leading-7 text-[#F5EEE8]/82 sm:text-lg">
                    {slide?.description || 'A meaningful life is built through sincere intentions and consistent actions. MOMIN brings habits, personal growth and Deen together in one thoughtful space.'}
                  </p>
                  {index === 0 && (
                    <>
                      <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#F5EEE8]/75 sm:text-sm">
                        {['Build meaningful daily habits', 'Explore authentic Islamic practices', 'Track your personal progress'].map((item) => (
                          <li key={item} className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-[#B99A62]" />{item}</li>
                        ))}
                      </ul>
                      <div className="mt-8 flex flex-wrap gap-3">
                        <Link href={signedIn ? '/home' : '/register'} className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#F5EEE8] px-5 text-sm font-semibold text-[#0B090A] transition hover:-translate-y-0.5 hover:bg-white">Begin your journey <ArrowRight className="h-4 w-4" /></Link>
                        <a href="#habits" className="inline-flex h-12 items-center rounded-xl border border-[#F5EEE8]/25 bg-[#0B090A]/20 px-5 text-sm font-medium text-[#F5EEE8] backdrop-blur-md transition hover:bg-[#F5EEE8]/10">Discover MOMIN</a>
                      </div>
                    </>
                  )}
                  {isAdmin && active && <Link href="/admin/content" className="mt-6 inline-flex text-xs text-[#F5EEE8]/70 underline underline-offset-4">Edit slide content</Link>}
                </section>
              );
            })}
          </div>
        </div>

        <div className="safe-b absolute inset-x-0 bottom-0 z-20 px-4 pb-4 sm:px-8 sm:pb-6">
          <div className="mx-auto flex max-w-7xl items-center justify-between rounded-2xl border border-[#B99A62]/25 bg-[#0B090A]/90 px-3 py-2.5 sm:px-5">
            <div className="flex items-center gap-2">
              <button onClick={() => go(i - 1)} aria-label="Previous slide" className="rounded-lg p-2 text-[#F5EEE8]/70 hover:bg-[#F5EEE8]/10 hover:text-white"><ChevronLeft className="h-4 w-4" /></button>
              {[0, 1, 2, 3].map((index) => (
                <button key={index} role="tab" aria-selected={i === index} aria-label={`Slide ${index + 1}`} onClick={() => go(index)} className="flex h-8 w-7 items-center sm:w-9">
                  <span className={cn('h-0.5 w-full rounded-full transition-all', i === index ? 'bg-[#F5EEE8]' : 'bg-[#F5EEE8]/25')} />
                </button>
              ))}
              <button onClick={() => go(i + 1)} aria-label="Next slide" className="rounded-lg p-2 text-[#F5EEE8]/70 hover:bg-[#F5EEE8]/10 hover:text-white"><ChevronRight className="h-4 w-4" /></button>
            </div>
            {!reduced && <button onClick={() => setPlaying((value) => !value)} aria-label={playing ? 'Pause automatic slides' : 'Play automatic slides'} className="rounded-lg p-2 text-[#F5EEE8]/70 hover:bg-[#F5EEE8]/10 hover:text-white">{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</button>}
          </div>
        </div>
      </section>

      <section id="philosophy" className="relative bg-[#481722] py-24 sm:py-32">
        <div aria-hidden className="islamic-pattern pointer-events-none absolute inset-0 opacity-25 [mask-image:linear-gradient(90deg,black,transparent)]" />
        <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
          <div data-reveal className="reveal-ready">
            <SectionHeading eyebrow="01 · Our philosophy" title="A life shaped by faith, discipline and growth." description="Lasting change begins with what we believe, grows through what we practice, and deepens with every sincere step forward." />
          </div>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {[
              { Icon: MoonStar, title: 'Faith', arabic: 'إيمان', text: 'Root daily intentions in remembrance, learning and a sincere connection with Allah.' },
              { Icon: Check, title: 'Discipline', arabic: 'انضباط', text: 'Make meaningful actions part of your routine, one consistent day at a time.' },
              { Icon: Sprout, title: 'Growth', arabic: 'نمو', text: 'Notice your progress with patience and keep moving towards a more intentional life.' },
            ].map(({ Icon, title, arabic, text }, index) => (
              <article key={title} data-reveal className="reveal-ready manuscript-content-frame min-h-[300px] rounded-[1.75rem] bg-[#18100F] p-7" style={{ transitionDelay: `${index * 90}ms` }}>
                <div className="flex items-start justify-between">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[#B99A62]/45 text-[#B99A62]"><Icon className="h-5 w-5" /></span>
                  <span dir="rtl" className="font-serif text-2xl text-[#E8D5BD]/75">{arabic}</span>
                </div>
                <h3 className="mt-10 font-serif text-4xl text-[#F5EEE8]">{title}</h3>
                <p className="mt-3 max-w-xs text-sm leading-7 text-[#E8D5BD]/80">{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="habits" className="relative min-h-[760px] bg-[#18100F] py-24 text-[#F5EEE8] sm:py-32">
        <div aria-hidden className="islamic-pattern pointer-events-none absolute inset-y-0 right-0 w-1/3 opacity-20 [mask-image:linear-gradient(to_left,black,transparent)]" />
        <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 sm:px-8 lg:grid-cols-[0.82fr_1.18fr]">
          <div data-reveal className="reveal-ready">
            <SectionHeading eyebrow="02 · Habits" title="Your days shape your life." description="Meaningful change begins with small actions repeated consistently. Create routines, set goals and build habits that support the person you want to become." />
            {features(['Daily habits', 'Goals by period', 'Streak tracking'])}
            <Link href={signedIn ? '/habits' : '/register'} className="mt-8 inline-flex h-12 items-center gap-2 rounded-xl bg-[#0B090A] px-5 text-sm font-semibold text-[#F5EEE8] transition hover:-translate-y-0.5 hover:bg-[#18100F]">Build better habits <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div data-reveal className="reveal-ready relative min-h-[430px] rounded-[2rem] border border-[#B99A62]/35 bg-[linear-gradient(145deg,#241614,#18100F)] p-5 shadow-[0_30px_80px_rgba(0,0,0,.3)] sm:p-8">
            <div className="islamic-pattern absolute inset-5 rounded-[1.5rem] border border-[#B99A62]/15 opacity-35" />
            <div className="relative ml-auto max-w-md rounded-2xl border border-[#B99A62]/35 bg-[#F5EEE8] p-5 shadow-xl">
              <div className="flex items-center justify-between"><p className="text-sm font-semibold">Today</p><span className="text-xs text-[#481722]">4 of 6</span></div>
              <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[#0B090A]/10"><div className="h-full w-[67%] rounded-full bg-[#B99A62]" /></div>
              {['Morning Qur’an', 'Fajr Salah', 'Evening walk', 'Read for 20 minutes'].map((name, index) => (
                <div key={name} className="mt-3 flex items-center gap-3 rounded-xl border border-[#B99A62]/30 bg-[#E8D5BD] p-3 text-[#0B090A]">
                  <span className={cn('flex h-7 w-7 items-center justify-center rounded-full', index < 2 ? 'bg-[#0B090A] text-[#F5EEE8]' : 'border border-[#0B090A]/15')}>{index < 2 && <Check className="h-3.5 w-3.5" />}</span>
                  <span className="text-sm">{name}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="deen" className="relative bg-[#0B090A] py-24 text-[#F5EEE8] sm:py-32">
        <div aria-hidden className="islamic-pattern pointer-events-none absolute inset-0 opacity-25 [mask-image:linear-gradient(to_bottom,black,transparent_80%)]" />
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div data-reveal className="reveal-ready">
            <SectionHeading eyebrow="03 · Deen" title="Never stop learning your Deen." description="Build a thoughtful daily practice with Sunnah, remembrance and supplication." />
          </div>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {[
              { icon: MoonStar, title: 'SUNNAH', text: 'Discover the teachings and everyday practices of Prophet Muhammad ﷺ.', className: 'border border-[#B99A62]/25 bg-[#18100F] text-[#F5EEE8]' },
              { icon: Bookmark, title: 'DHIKR', text: 'Explore morning and evening adhkar with Arabic, transliteration and translation.', className: 'border border-[#B99A62]/25 bg-[#18100F] text-[#F5EEE8]' },
              { icon: HeartHandshake, title: 'DUA', text: 'Discover everyday supplications with translations and source references.', className: 'border border-[#B99A62]/40 bg-[#241614] text-[#F5EEE8]' },
            ].map(({ icon: Icon, title, text, className }, index) => (
              <article key={title} data-reveal className={cn('reveal-ready group min-h-[320px] rounded-[1.75rem] p-7 shadow-[0_18px_50px_rgba(11,9,10,.07)] transition duration-500 hover:-translate-y-2', className)} style={{ transitionDelay: `${index * 90}ms` }}>
                <span className="flex h-12 w-12 items-center justify-center rounded-full border border-current/20"><Icon className="h-5 w-5" /></span>
                <h3 className="mt-12 font-serif text-4xl tracking-tight">{title}</h3>
                <p className="mt-4 max-w-xs text-sm leading-7 text-current/70">{text}</p>
              </article>
            ))}
          </div>
          <Link href={signedIn ? '/deen' : '/register'} className="mt-8 inline-flex h-12 items-center gap-2 rounded-xl bg-[#0B090A] px-5 text-sm font-semibold text-[#F5EEE8] transition hover:-translate-y-0.5">Explore Deen <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </section>

      <section id="salah" className="relative min-h-[760px] overflow-hidden bg-[#0B090A] py-24 sm:py-32">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/landing/modern-architecture.jpg" alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover opacity-25 [filter:sepia(.3)_saturate(.55)_hue-rotate(330deg)_brightness(.72)]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_75%_35%,rgba(185,154,98,.28),transparent_28%),linear-gradient(90deg,#0B090A_0%,rgba(11,9,10,.86)_52%,rgba(11,9,10,.35)_100%)]" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-5 sm:px-8 lg:grid-cols-[0.9fr_1.1fr]">
          <div data-reveal className="reveal-ready">
            <SectionHeading eyebrow="04 · Salah" title="Let your day be guided by Salah." description="Keep your daily routine connected to the five daily prayers with location-based schedules, reminders and personal tracking." />
            {features(['Local prayer times', 'Five daily Salah', 'Reminders and tracking'])}
            <Link href={signedIn ? '/settings/prayer' : '/register'} className="mt-8 inline-flex h-12 items-center gap-2 rounded-xl bg-[#F5EEE8] px-5 text-sm font-semibold text-[#0B090A] transition hover:-translate-y-0.5">Stay connected with Salah <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div data-reveal className="reveal-ready islamic-arch rounded-t-[48%] border border-[#B99A62]/35 bg-[#18100F] p-5 pt-14 shadow-2xl sm:p-8 sm:pt-20">
            <div className="flex items-center justify-between"><div><p className="eyebrow text-[#F5EEE8]/60">Your location</p><p className="mt-1 flex items-center gap-2 text-sm"><MapPin className="h-4 w-4 text-[#B99A62]" />Prayer schedule</p></div><CalendarDays className="h-5 w-5 text-[#F5EEE8]/70" /></div>
            <div className="mt-7 grid grid-cols-5 gap-2">
              {['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'].map((name, index) => (
                <div key={name} className={cn('rounded-xl border px-2 py-4 text-center', index === 2 ? 'border-[#B99A62]/60 bg-[#B99A62]/15' : 'border-[#F5EEE8]/10 bg-[#F5EEE8]/5')}>
                  <p className="text-[10px] uppercase text-[#F5EEE8]/60 sm:text-xs">{name}</p><p className="mt-3 font-serif text-lg sm:text-2xl">{['05:12', '12:28', '15:51', '18:02', '19:24'][index]}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="progress" className="relative bg-[#241614] py-24 text-[#F5EEE8] sm:py-32">
        <div aria-hidden className="islamic-pattern pointer-events-none absolute inset-y-0 left-0 w-1/3 opacity-20 [mask-image:linear-gradient(to_right,black,transparent)]" />
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="grid items-end gap-8 lg:grid-cols-2">
            <div data-reveal className="reveal-ready"><SectionHeading eyebrow="05 · Personal progress" title="Every good step matters." description="Understand your consistency and celebrate the progress you make across habits, goals and personal milestones." /></div>
            <div data-reveal className="reveal-ready lg:justify-self-end"><Link href={signedIn ? '/insights' : '/register'} className="inline-flex h-12 items-center gap-2 rounded-xl border border-[#B99A62]/40 bg-[#F5EEE8] px-5 text-sm font-semibold text-[#0B090A] transition hover:-translate-y-0.5">Discover your progress <ArrowRight className="h-4 w-4" /></Link></div>
          </div>
          {features(['Progress insights', 'Goals and streaks', 'Earned achievements'])}
          <div className="mt-12 grid gap-4 md:grid-cols-[1.4fr_.6fr]">
            <div data-reveal className="reveal-ready card border-[#B99A62]/20 bg-[#18100F] p-6">
              <div className="flex items-center justify-between"><p className="eyebrow text-[#E8D5BD]">Completion trend</p><BarChart3 className="h-5 w-5 text-[#B99A62]" /></div>
              <div className="mt-8 flex h-48 items-end gap-2 sm:gap-4">{[38, 48, 44, 62, 57, 74, 82, 68, 88, 76, 92, 84].map((height, index) => <div key={index} className="flex-1 rounded-t-md bg-[#E8D5BD]/10"><div className="w-full rounded-t-md bg-[#B99A62]" style={{ height: `${height}%` }} /></div>)}</div>
            </div>
            <div data-reveal className="reveal-ready grid grid-cols-2 gap-3 md:grid-cols-1">
              {[{ Icon: Award, title: '12 milestones', text: 'Earned' }, { Icon: Sprout, title: '21 day streak', text: 'Personal activity' }].map(({ Icon, title, text }) => (
                <div key={title} className="rounded-2xl border border-[#B99A62]/20 bg-[#18100F] p-5"><Icon className="h-5 w-5 text-[#B99A62]" /><p className="mt-5 font-serif text-2xl">{title}</p><p className="mt-1 text-xs text-[#E8D5BD]">{text}</p></div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="community" className="relative bg-[#481722] py-24 text-[#F5EEE8] sm:py-32">
        <div aria-hidden className="islamic-pattern pointer-events-none absolute inset-y-0 right-0 w-1/4 opacity-30 [mask-image:linear-gradient(to_left,black,transparent)]" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-5 sm:px-8 lg:grid-cols-2">
          <div data-reveal className="reveal-ready">
            <SectionHeading eyebrow="06 · Community" title="Grow in goodness, together." description="Connect with people who value learning, personal growth and meaningful actions. Share beneficial experiences and encourage one another." />
            {features(['Meaningful posts', 'Discover people', 'Positive connections'])}
            <Link href={signedIn ? '/community' : '/register'} className="mt-8 inline-flex h-12 items-center gap-2 rounded-xl bg-[#F5EEE8] px-5 text-sm font-semibold text-[#0B090A] transition hover:-translate-y-0.5">Discover the community <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div data-reveal className="reveal-ready relative min-h-[440px]">
            <div className="absolute right-0 top-0 w-[84%] rounded-2xl border border-[#F5EEE8]/15 bg-[#0B090A]/35 p-5 backdrop-blur-xl">
              <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F5EEE8] font-serif text-[#0B090A]">A</span><div><p className="text-sm font-semibold">Aisha</p><p className="text-xs text-[#F5EEE8]/60">Shared a reflection</p></div></div>
              <p className="mt-5 text-sm leading-7 text-[#F5EEE8]/80">A small morning routine has made my day feel calmer and more intentional.</p>
            </div>
            <div className="absolute bottom-0 left-0 w-[72%] rounded-2xl border border-[#F5EEE8]/15 bg-[#F5EEE8]/10 p-5 shadow-2xl backdrop-blur-xl">
              <div className="flex items-center gap-2"><Users className="h-4 w-4 text-[#B99A62]" /><p className="text-sm font-semibold">People growing together</p></div>
              <div className="mt-5 flex items-center gap-3">
                <span className="font-serif text-4xl tabular-nums text-[#E8D5BD]">{memberCount.toLocaleString()}</span>
                <span className="text-sm text-[#F5EEE8]/75">{memberCount === 1 ? 'member' : 'members'} across MOMIN</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="relative flex min-h-[620px] items-center overflow-hidden bg-[#0B090A] py-24">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/landing/starry-night.jpg" alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover opacity-30 [filter:sepia(.35)_saturate(.55)_hue-rotate(330deg)_brightness(.72)]" />
        <div className="absolute inset-0 bg-[linear-gradient(0deg,rgba(11,9,10,.9),rgba(11,9,10,.6)),radial-gradient(circle_at_50%_30%,rgba(185,154,98,.22),transparent_32%)]" />
        <OrnamentalBorder className="absolute inset-3 opacity-60 sm:inset-5" />
        <IslamicArchFrame className="relative mx-auto w-full max-w-5xl px-5 py-20 text-center sm:px-8">
          <div aria-hidden className="islamic-pattern absolute inset-0 opacity-25" />
          <div data-reveal className="reveal-ready relative mx-auto max-w-4xl">
          <p className="eyebrow text-[#F5EEE8]/60">Your next step</p>
          <GoldSectionHeading className="mt-5 text-[clamp(3.25rem,8vw,7rem)] leading-[0.92] tracking-[-0.04em]">You do not have to be perfect to begin.</GoldSectionHeading>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-7 text-[#F5EEE8]/78 sm:text-lg">Start where you are. Build better habits, learn your Deen and take meaningful steps towards an intentional life.</p>
          <Link href={signedIn ? '/home' : '/register'} className="mt-9 inline-flex h-14 items-center gap-2 rounded-xl bg-[#F5EEE8] px-6 text-sm font-semibold text-[#0B090A] transition hover:-translate-y-0.5 hover:bg-white">Create your free account <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </IslamicArchFrame>
      </section>

      <footer className="border-t border-[#F5EEE8]/10 bg-[#0B090A] px-5 py-8 sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div><Wordmark className="text-[#F5EEE8]" /><p className="mt-2 text-xs text-[#F5EEE8]/55">Faith with sincerity. Growth through action. A life of purpose.</p></div>
          <div className="flex items-center gap-5 text-xs text-[#F5EEE8]/65"><span>© {new Date().getFullYear()} MOMIN</span><Link href="/terms" className="hover:text-[#F5EEE8]">Terms</Link><Link href="/privacy" className="hover:text-[#F5EEE8]">Privacy</Link></div>
        </div>
      </footer>
    </main>
  );
}
