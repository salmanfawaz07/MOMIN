'use client';

import { useEffect, useState } from 'react';
import { MoonStar } from 'lucide-react';
import { nextRamadanBoundary, type RamadanBoundary } from '@/lib/dates.ts';

function countdownParts(milliseconds: number) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  return [
    { label: 'Days', value: Math.floor(seconds / 86_400) },
    { label: 'Hours', value: Math.floor((seconds % 86_400) / 3_600) },
    { label: 'Minutes', value: Math.floor((seconds % 3_600) / 60) },
    { label: 'Seconds', value: seconds % 60 },
  ];
}

export function RamadanCountdown({ timeZone }: { timeZone: string }) {
  const [now, setNow] = useState(() => new Date());
  const [boundary, setBoundary] = useState<RamadanBoundary | null>(() => nextRamadanBoundary(new Date(), timeZone));

  useEffect(() => {
    setBoundary(nextRamadanBoundary(new Date(), timeZone));
  }, [timeZone]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (boundary && now.getTime() >= boundary.at.getTime()) {
      setBoundary(nextRamadanBoundary(now, timeZone));
    }
  }, [boundary, now, timeZone]);

  const parts = boundary ? countdownParts(boundary.at.getTime() - now.getTime()) : null;
  return (
    <section aria-labelledby="ramadan-countdown-title" className="card relative isolate overflow-hidden border-accent/30 bg-gradient-to-br from-elevated via-surface to-bg p-5 sm:p-7">
      <div aria-hidden className="islamic-pattern pointer-events-none absolute inset-0 -z-10 opacity-[0.07]" />
      <div aria-hidden className="absolute -right-4 -top-5 -z-10 rotate-12 text-accent/15">
        <MoonStar className="h-36 w-36 sm:h-48 sm:w-48" strokeWidth={0.8} />
      </div>
      <div className="relative max-w-3xl">
        <p className="eyebrow flex items-center gap-2 text-accent-strong"><MoonStar className="h-4 w-4" aria-hidden />Ramadan countdown</p>
        <h2 id="ramadan-countdown-title" className="serif mt-2 text-3xl sm:text-4xl">
          {boundary?.phase === 'ongoing' ? 'Ramadan is underway' : 'A month of mercy is approaching'}
        </h2>
        <p className="mt-2 text-sm text-muted">
          {boundary?.phase === 'ongoing' ? 'Estimated time until Shawwal begins' : 'Estimated time until Ramadan begins'}
        </p>
        {parts ? (
          <div role="timer" aria-label="Ramadan calendar estimate countdown" aria-live="off" className="mt-5 grid grid-cols-4 gap-2 sm:max-w-xl sm:gap-3">
            {parts.map(({ label, value }) => (
              <div key={label} className="rounded-xl border border-line/15 bg-bg/35 px-2 py-3 text-center sm:px-4 sm:py-4">
                <p className="serif text-3xl tabular-nums text-accent-strong sm:text-4xl">{String(value).padStart(2, '0')}</p>
                <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted sm:text-xs">{label}</p>
              </div>
            ))}
          </div>
        ) : (
          <p role="status" className="mt-5 rounded-xl border border-line/15 bg-bg/35 p-4 text-sm text-muted">
            A Ramadan estimate is unavailable for this timezone.
          </p>
        )}
        <p className="mt-4 max-w-2xl text-xs leading-5 text-muted">
          Based on the Umm al-Qura Hijri calendar and your saved location timezone. This is an estimate; Ramadan begins according to the applicable moon-sighting announcement.
        </p>
      </div>
    </section>
  );
}
