'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { Wordmark } from './brand';
import { cn } from '@/lib/utils';

export interface Slide { position: number; label: string; heading: string; description: string; background_image_url: string }
const BACKGROUNDS = [
  '/images/landing/sunrise-mountains.jpg',
  '/images/landing/forest-rays.jpg',
  '/images/landing/modern-architecture.jpg',
  '/images/landing/starry-night.jpg',
];
const LIGHTING = [
  'radial-gradient(ellipse at 73% 16%, rgb(245 194 116 / .34), transparent 44%), linear-gradient(90deg, rgb(19 17 17 / .76) 0%, rgb(19 17 17 / .43) 52%, rgb(19 17 17 / .06) 100%), linear-gradient(0deg, rgb(19 17 17 / .62), transparent 54%)',
  'radial-gradient(ellipse at 76% 34%, rgb(122 173 116 / .2), transparent 48%), linear-gradient(90deg, rgb(10 19 15 / .78) 0%, rgb(10 19 15 / .42) 54%, rgb(10 19 15 / .08) 100%), linear-gradient(0deg, rgb(10 19 15 / .68), transparent 56%)',
  'radial-gradient(ellipse at 78% 16%, rgb(243 218 175 / .16), transparent 44%), linear-gradient(90deg, rgb(23 21 20 / .75) 0%, rgb(23 21 20 / .42) 54%, rgb(23 21 20 / .08) 100%), linear-gradient(0deg, rgb(23 21 20 / .65), transparent 56%)',
  'radial-gradient(ellipse at 74% 14%, rgb(123 151 209 / .2), transparent 46%), linear-gradient(90deg, rgb(8 14 29 / .8) 0%, rgb(8 14 29 / .44) 54%, rgb(8 14 29 / .1) 100%), linear-gradient(0deg, rgb(8 14 29 / .7), transparent 58%)',
];
const INTERVAL = 8000;

export function Landing({ slides, signedIn, isAdmin }: { slides: Slide[]; signedIn: boolean; isAdmin: boolean }) {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [hold, setHold] = useState(false);
  const [reduced, setReduced] = useState(true);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const n = 4;
  const go = useCallback((k: number, manual = true) => { setI(((k % n) + n) % n); if (manual) setPlaying(false); }, []);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const f = () => { setReduced(mq.matches); if (mq.matches) setPlaying(false); };
    f(); mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, []);
  useEffect(() => {
    if (!playing || hold || reduced) return;
    const t = setTimeout(() => setI((x) => (x + 1) % n), INTERVAL);
    return () => clearTimeout(t);
  }, [i, playing, hold, reduced]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (/INPUT|TEXTAREA|SELECT/.test(el.tagName)) return;
      if (e.key === 'ArrowRight') go(i + 1); else if (e.key === 'ArrowLeft') go(i - 1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [i, go]);

  const by = new Map(slides.map((s) => [s.position, s]));
  return (
    <div data-theme="dark" className="relative h-[100dvh] min-h-[560px] w-full overflow-hidden bg-[#121312] text-[#F4EFE7]"
      onPointerEnter={(e) => e.pointerType === 'mouse' && setHold(true)} onPointerLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}
      onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
      onTouchEnd={(e) => { const s = touch.current; touch.current = null; if (!s) return; const dx = e.changedTouches[0].clientX - s.x, dy = e.changedTouches[0].clientY - s.y; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(i + (dx < 0 ? 1 : -1)); }}>
      {BACKGROUNDS.map((fallback, k) => {
        const active = i === k;
        const img = by.get(k + 1)?.background_image_url || fallback;
        return (
          <div key={k} aria-hidden className={cn('absolute inset-0 overflow-hidden transition-opacity duration-[1200ms] ease-in-out', active ? 'opacity-100' : 'opacity-0')}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img} alt="" className={cn('absolute inset-0 h-full w-full object-cover transition-transform duration-[12000ms] ease-out', active ? 'scale-105' : 'scale-100')} />
            <div className="absolute inset-0" style={{ backgroundImage: LIGHTING[k] }} />
          </div>
        );
      })}

      <header className="safe-t absolute inset-x-0 top-0 z-20 px-4 pt-4 sm:px-8 sm:pt-6">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 rounded-2xl border border-white/15 bg-black/25 px-4 py-3 shadow-[0_12px_48px_rgb(0_0_0_/_0.18)] backdrop-blur-xl sm:px-6">
          <Wordmark />
          <nav aria-label="Account" className="flex items-center gap-1.5 sm:gap-2">
            {signedIn ? (
              <Link href="/home" className="inline-flex h-10 items-center rounded-xl border border-white/20 bg-white/10 px-4 text-sm font-medium text-white transition hover:bg-white/20 sm:px-5">Open app</Link>
            ) : (
              <>
                <Link href="/login" className="inline-flex h-10 items-center rounded-xl px-3 text-sm text-white/85 transition hover:bg-white/10 hover:text-white sm:px-4">Login</Link>
                <Link href="/register" className="inline-flex h-10 items-center rounded-xl border border-white/35 bg-white/10 px-4 text-sm font-medium text-white transition hover:border-white/55 hover:bg-white/20 sm:px-5">Sign Up</Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="relative z-10 flex h-full flex-col justify-end px-4 pb-36 pt-24 sm:px-8 sm:pb-32 md:justify-center md:pb-20" aria-roledescription="carousel" aria-label="Introduction">
        <div className="relative mx-auto w-full max-w-7xl md:px-8">
          {[0, 1, 2, 3].map((k) => {
            const s = by.get(k + 1);
            const active = i === k;
            const empty = !s || (!s.label && !s.heading && !s.description);
            return (
              <section key={k} role="group" aria-roledescription="slide" aria-label={`Slide ${k + 1} of ${n}`} aria-hidden={!active}
                className={cn('w-full max-w-3xl rounded-[1.75rem] border border-white/20 bg-black/25 p-6 shadow-[0_24px_90px_rgb(0_0_0_/_0.28)] backdrop-blur-2xl transition-all duration-[900ms] ease-out sm:p-9 md:p-12', active ? 'relative translate-y-0 opacity-100' : 'pointer-events-none absolute inset-x-0 bottom-0 translate-y-3 opacity-0 md:top-0')}>
                <div className="mb-6 flex items-center gap-3">
                  <span className="flex h-9 min-w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 px-2 font-serif text-xs tracking-[0.18em] text-white/90">{String(k + 1).padStart(2, '0')}</span>
                  {s?.label && <p className="eyebrow text-white/70">{s.label}</p>}
                </div>
                {s?.heading && <h1 className="max-w-2xl font-serif text-[clamp(2.4rem,6.2vw,5.25rem)] font-medium leading-[1.02] tracking-[-0.035em] text-white">{s.heading}</h1>}
                {s?.description && <p className="mt-5 max-w-xl text-sm leading-relaxed text-white/80 sm:mt-6 sm:text-base md:text-lg">{s.description}</p>}
                {empty && isAdmin && active && <Link href="/admin/content" className="mt-6 inline-flex rounded-lg border border-white/20 bg-white/10 px-4 py-2.5 text-sm text-white/90 transition hover:bg-white/20">Edit slide content</Link>}
              </section>
            );
          })}
        </div>
      </main>

      <div className="safe-b absolute inset-x-0 bottom-0 z-20 px-4 pb-4 sm:px-8 sm:pb-6">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 rounded-2xl border border-white/15 bg-black/30 p-3 shadow-[0_12px_48px_rgb(0_0_0_/_0.22)] backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex items-center justify-between gap-4 sm:justify-start">
            <div role="tablist" aria-label="Choose slide" className="flex items-center gap-1">
              {[0, 1, 2, 3].map((k) => (
                <button key={k} role="tab" aria-selected={i === k} aria-label={`Slide ${k + 1} of ${n}`} onClick={() => go(k)} className="group flex h-9 w-11 items-center sm:w-12">
                  <span className={cn('h-[2px] w-full origin-left rounded transition-all duration-500', i === k ? 'bg-white shadow-[0_0_12px_rgb(255_255_255_/_0.65)]' : 'bg-white/35 group-hover:bg-white/65')} />
                </button>
              ))}
            </div>
            {!reduced && (
              <button onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause automatic slides' : 'Play automatic slides'} className="rounded-lg border border-white/15 bg-white/5 p-2 text-white/75 transition hover:bg-white/15 hover:text-white">
                {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>
            )}
          </div>
          <footer className="flex items-center justify-between gap-4 border-t border-white/10 px-1 pt-2 text-xs text-white/65 sm:justify-end sm:border-0 sm:px-0 sm:pt-0">
            <span>© {new Date().getFullYear()} MOMIN</span>
            <div className="flex items-center gap-4">
              <Link href="/terms" className="transition hover:text-white">Terms</Link>
              <Link href="/privacy" className="transition hover:text-white">Privacy</Link>
            </div>
          </footer>
        </div>
      </div>
      <div aria-live="polite" className="sr-only">Slide {i + 1} of {n}</div>
    </div>
  );
}
