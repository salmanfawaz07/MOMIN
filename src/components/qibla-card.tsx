'use client';

import Link from 'next/link';
import { ArrowUpRight, Compass, MapPin } from 'lucide-react';
import { useMemo } from 'react';
import { useApp } from './data';
import { qiblaBearing } from '@/lib/qibla';

export function QiblaCard() {
  const { prayerPreferences } = useApp();
  const bearing = useMemo(() => {
    if (prayerPreferences?.latitude == null || prayerPreferences.longitude == null) return null;
    return qiblaBearing(Number(prayerPreferences.latitude), Number(prayerPreferences.longitude));
  }, [prayerPreferences]);

  return (
    <Link href="/qibla" className="card group block min-w-0 overflow-hidden p-5 transition hover:border-accent-strong/35 hover:bg-elevated/60">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Qibla Finder</p>
          <p className="serif mt-1 text-2xl">Face the Kaaba</p>
        </div>
        <span className="flex h-10 w-10 items-center justify-center rounded-full border border-accent-strong/25 bg-accent-strong/10 text-accent-strong">
          <Compass className="h-5 w-5" aria-hidden />
        </span>
      </div>
      <div className="mt-4 flex items-end justify-between gap-3">
        <div>
          {bearing == null
            ? <p className="flex items-center gap-1.5 text-sm text-muted"><MapPin className="h-3.5 w-3.5" aria-hidden />Set your prayer location</p>
            : <><p className="serif text-4xl tabular-nums">{Math.round(bearing)}°</p><p className="mt-1 text-xs text-muted">From true north</p></>}
        </div>
        <span className="inline-flex items-center gap-1 text-sm font-medium text-accent-strong">
          Open compass <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
        </span>
      </div>
    </Link>
  );
}
