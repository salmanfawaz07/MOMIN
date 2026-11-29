'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { Wordmark } from './brand';
import { cn } from '@/lib/utils';

export interface Slide { position: number; label: string; heading: string; description: string; background_image_url: string }
const BGS = [
  'radial-gradient(1200px 720px at 80% 8%, rgb(185 154 80 / .20), transparent 60%), radial-gradient(900px 640px at 6% 104%, rgb(73 52 45 / .95), transparent 66%), #201B19',
  'radial-gradient(1000px 800px at 92% 92%, rgb(185 154 80 / .17), transparent 60%), radial-gradient(1100px 720px at -4% 18%, rgb(73 52 45 / .88), transparent 62%), #1d1816',
  'radial-gradient(900px 900px at 62% -12%, rgb(73 52 45 / .95), transparent 64%), radial-gradient(720px 520px at 104% 72%, rgb(185 154 80 / .15), transparent 60%), #1b1614',
  'radial-gradient(1200px 640px at 18% 112%, rgb(185 154 80 / .19), transparent 62%), radial-gradient(900px 720px at 102% -2%, rgb(73 52 45 / .92), transparent 64%), #201B19',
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
    <div data-theme="dark" className="relative h-[100dvh] min-h-[560px] w-full overflow-hidden bg-bg text-fg"
      onPointerEnter={(e) => e.pointerType === 'mouse' && setHold(true)} onPointerLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}
      onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
      onTouchEnd={(e) => { const s = touch.current; touch.current = null; if (!s) return; const dx = e.changedTouches[0].clientX - s.x, dy = e.changedTouches[0].clientY - s.y; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(i + (dx < 0 ? 1 : -1)); }}>
      {/* Backgrounds: stacked layers cross-fade */}
      {[0, 1, 2, 3].map((k) => {
        const img = by.get(k + 1)?.background_image_url;
        return (
          <div key={k} aria-hidden className={cn('absolute inset-0 transition-opacity duration-[1200ms] ease-in-out', i === k ? 'opacity-100' : 'opacity-0')} style={{ background: BGS[k] }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {img && <img src={img} alt="" className="absolute inset-0 h-full w-full object-cover opacity-45" />}
            {img && <div className="absolute inset-0 bg-gradient-to-r from-bg/90 via-bg/55 to-transparent" />}
          </div>
        );
      })}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-t from-bg/70 via-transparent to-bg/30" />

      <header className="safe-t absolute inset-x-0 top-0 z-20 flex items-center justify-between px-6 py-6 sm:px-12">
        <Wordmark />
        <nav aria-label="Account" className="flex items-center gap-2">
          {signedIn ? (
            <Link href="/home" className="inline-flex h-10 items-center rounded-md bg-gold px-5 text-sm font-medium text-gold-ink hover:brightness-110">Open app</Link>
          ) : (
            <>
              <Link href="/login" className="inline-flex h-10 items-center rounded-md px-4 text-sm text-fg/90 hover:bg-line/10">Login</Link>
              <Link href="/register" className="inline-flex h-10 items-center rounded-md border border-gold/60 px-5 text-sm font-medium text-gold hover:bg-gold hover:text-gold-ink">Sign Up</Link>
            </>
          )}
        </nav>
      </header>

      <main className="relative z-10 flex h-full flex-col justify-end px-6 pb-32 sm:px-12 md:justify-center md:pb-12" aria-roledescription="carousel" aria-label="Introduction">
        <div className="relative max-w-2xl md:ml-[4vw]">
          {[0, 1, 2, 3].map((k) => {
            const s = by.get(k + 1);
            const active = i === k;
            const empty = !s || (!s.label && !s.heading && !s.description);
            return (
              <section key={k} role="group" aria-roledescription="slide" aria-label={`Slide ${k + 1} of ${n}`} aria-hidden={!active}
                className={cn('transition-all duration-[900ms] ease-out', active ? 'relative translate-y-0 opacity-100' : 'pointer-events-none absolute inset-x-0 bottom-0 translate-y-3 opacity-0 md:top-0')}>
                <p className="mb-5 font-serif text-sm tracking-[0.3em] text-gold">{String(k + 1).padStart(2, '0')}</p>
                {s?.label && <p className="eyebrow mb-4 text-fg/70">{s.label}</p>}
                {s?.heading && <h1 className="serif text-[clamp(2.4rem,6.2vw,5rem)] font-medium leading-[1.02] text-fg">{s.heading}</h1>}
                {s?.description && <p className="mt-6 max-w-lg text-base leading-relaxed text-fg/75 md:text-lg">{s.description}</p>}
                {empty && isAdmin && active && <Link href="/admin/content" className="text-xs text-muted underline underline-offset-4 hover:text-fg">Edit slide content</Link>}
              </section>
            );
          })}
        </div>
      </main>

      <div className="absolute inset-x-0 bottom-0 z-20 flex items-end justify-between gap-6 px-6 pb-6 sm:px-12 safe-b">
        <div className="flex items-center gap-4 md:ml-[4vw]">
          <div role="tablist" aria-label="Choose slide" className="flex items-center gap-1">
            {[0, 1, 2, 3].map((k) => (
              <button key={k} role="tab" aria-selected={i === k} aria-label={`Slide ${k + 1} of ${n}`} onClick={() => go(k)} className="group flex h-10 w-12 items-center">
                <span className={cn('h-[2px] w-full origin-left rounded transition-all duration-500', i === k ? 'bg-gold' : 'bg-fg/25 group-hover:bg-fg/50')} />
              </button>
            ))}
          </div>
          {!reduced && (
            <button onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause automatic slides' : 'Play automatic slides'} className="rounded-md p-2 text-fg/60 hover:bg-line/10 hover:text-fg">
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </button>
          )}
        </div>
        <footer className="hidden items-center gap-5 text-xs text-fg/50 sm:flex">
          <span>© {new Date().getFullYear()} MOMIN</span>
          <Link href="/terms" className="hover:text-fg">Terms</Link>
          <Link href="/privacy" className="hover:text-fg">Privacy</Link>
        </footer>
      </div>
      <div aria-live="polite" className="sr-only">Slide {i + 1} of {n}</div>
    </div>
  );
}
