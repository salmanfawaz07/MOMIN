'use client';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { useApp } from '@/components/data';
import { HabitRow } from '@/components/habit-controls';
import { IslamicMonthContent as IslamicMonthContentView } from '@/components/islamic-month-content';
import { RamadanCountdown } from '@/components/ramadan-countdown';
import { Button, EmptyState, ErrorState, Skeleton } from '@/components/ui';
import { addDays, addMonths, endOfMonth, hijriDateIn, longDate, monthLabel, startOfMonth, startOfWeek, WEEKDAY_SHORT, weekdayOrder, type YMD } from '@/lib/dates.ts';
import { createClient } from '@/lib/supabase/client';
import { ISLAMIC_MONTHS, isPublishedIslamicMonthContent, type IslamicMonthContent } from '@/lib/islamic-months';
import { aggregateDays, habitDayStates, weeklyDone, type CompletionLite, type DayCell } from '@/lib/schedule.ts';
import type { Habit } from '@/lib/types';
import { cn } from '@/lib/utils';

const GROUPS: { state: DayCell['state'][]; label: string }[] = [
  { state: ['completed'], label: 'Completed' }, { state: ['partial'], label: 'Partially completed' }, { state: ['missed'], label: 'Missed' }, { state: ['pending', 'upcoming'], label: 'Scheduled' },
];

function CurrentIslamicMonth({
  monthNumber,
  hijriYear,
  timeZone,
}: {
  monthNumber: number | null;
  hijriYear: number | null;
  timeZone: string;
}) {
  const [content, setContent] = useState<IslamicMonthContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    if (monthNumber === null) {
      setContent(null);
      setLoading(false);
      setError(false);
      return () => { active = false; };
    }

    setLoading(true);
    setError(false);
    void (async () => {
      const { data, error: queryError } = await createClient().from('islamic_month_content')
        .select('month_number,month_name,introduction,significance,focus,recommended_practices,quran_verses,hadiths,reminders,preparation_guidance,publication_status,published_at,created_at,updated_at')
        .eq('month_number', monthNumber)
        .eq('publication_status', 'published')
        .maybeSingle();
        if (!active) return;
        if (queryError) {
          console.error('[islamic-month-content]', queryError);
          setContent(null);
          setError(true);
        } else {
          setContent(data as IslamicMonthContent | null);
        }
    })().finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [monthNumber, hijriYear, timeZone]);

  const defaultName = monthNumber ? ISLAMIC_MONTHS[monthNumber - 1] : null;
  return (
    <section aria-labelledby="islamic-month-heading" className="space-y-3">
      <header>
        <p className="eyebrow">The Islamic Month</p>
        <h2 id="islamic-month-heading" className="serif mt-1 text-3xl">
          {content && isPublishedIslamicMonthContent(content) ? content.month_name : defaultName ?? 'Current Hijri month'}
          {hijriYear && <span className="ml-2 text-base text-muted">{hijriYear} AH</span>}
        </h2>
      </header>
      {loading ? <Skeleton className="h-28" /> : error ? (
        <p role="status" className="card p-5 text-sm text-muted">Monthly content could not be loaded. Please try again later.</p>
      ) : monthNumber === null ? (
        <p className="card p-5 text-sm text-muted">The current Hijri month is unavailable in this browser.</p>
      ) : content && isPublishedIslamicMonthContent(content) ? (
        <IslamicMonthContentView content={content} />
      ) : (
        <p className="card p-5 text-sm text-muted">
          No monthly content has been published for {defaultName}. Check back later.
        </p>
      )}
    </section>
  );
}

export default function CalendarPage() {
  const { habits, versionsBy, compsBy, profile, today, now, prayerTimezone, loading, error, reload, latest } = useApp();
  const hijri = useMemo(() => hijriDateIn(prayerTimezone, now), [prayerTimezone, now]);
  const [selected, setSelected] = useState<YMD>(today);
  const [month, setMonth] = useState<YMD>(startOfMonth(today));
  const ws = profile.week_start;

  const gridStart = startOfWeek(month, ws);
  const gridEnd = addDays(startOfWeek(endOfMonth(month), ws), 6);
  const weeks = useMemo(() => { const out: YMD[][] = []; for (let d = gridStart; d <= gridEnd; d = addDays(d, 7)) out.push(Array.from({ length: 7 }, (_, i) => addDays(d, i))); return out; }, [gridStart, gridEnd]);
  const agg = useMemo(() => { const a = aggregateDays(habits, versionsBy, compsBy as Map<string, Map<YMD, CompletionLite>>, gridStart, gridEnd, today, ws); return new Map(a.days.map((d) => [d.date, d])); }, [habits, versionsBy, compsBy, gridStart, gridEnd, today, ws]);

  const items = useMemo(() => {
    const out: { habit: Habit; cell: DayCell; weekly: { done: number; target: number } | null }[] = [];
    for (const h of habits) {
      const comps = compsBy.get(h.id) ?? new Map();
      const cell = habitDayStates(versionsBy.get(h.id) ?? [], comps, selected, selected, today, ws)[0];
      if (cell.state === 'none') continue;
      const vs = versionsBy.get(h.id) ?? [];
      const v = [...vs].reverse().find((x) => x.effective_from <= selected);
      out.push({ habit: h, cell, weekly: v?.recurrence_type === 'weekly_target' ? { done: weeklyDone(comps, selected, ws), target: v.weekly_target ?? 1 } : null });
    }
    return out.sort((a, b) => a.habit.name.localeCompare(b.habit.name));
  }, [habits, versionsBy, compsBy, selected, today, ws]);

  const sel = agg.get(selected) ?? (() => { const a = aggregateDays(habits, versionsBy, compsBy as Map<string, Map<YMD, CompletionLite>>, selected, selected, today, ws); return a.days[0]; })();
  const denom = sel ? sel.completed + sel.partial + sel.missed + sel.pending : 0;
  const pctDone = denom ? Math.round((sel!.completed / denom) * 100) : null;

  const pick = (d: YMD) => { setSelected(d); if (startOfMonth(d) !== month) setMonth(startOfMonth(d)); };
  const key = (e: KeyboardEvent, d: YMD) => {
    const m: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (m[e.key]) { e.preventDefault(); const n = addDays(d, m[e.key]); pick(n); requestAnimationFrame(() => document.getElementById(`day-${n}`)?.focus()); }
  };
  const editable = selected <= today;

  return (
    <div className="animate-rise space-y-6">
      <RamadanCountdown timeZone={prayerTimezone} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="eyebrow">Consistency</p><h1 className="serif mt-1.5 text-4xl sm:text-5xl">Calendar</h1></div>
        <div className="flex items-center gap-1">
          <Button size="sm" onClick={() => { setMonth(startOfMonth(today)); setSelected(today); }}>Today</Button>
          <button onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month" className="rounded-md p-2 hover:bg-line/5"><ChevronLeft className="h-5 w-5" /></button>
          <h2 className="serif min-w-[10.5rem] text-center text-2xl" aria-live="polite">{monthLabel(month)}</h2>
          <button onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month" className="rounded-md p-2 hover:bg-line/5"><ChevronRight className="h-5 w-5" /></button>
        </div>
      </div>

      {error ? <ErrorState message={error} onRetry={() => reload('all')} /> : loading ? <Skeleton className="h-[480px]" /> : (
        <div className="grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0 space-y-6">
          <section aria-label="Month" className="card min-w-0 p-3 sm:p-5">
            <div role="grid" aria-label={monthLabel(month)}>
              <div role="row" className="mb-2 grid grid-cols-7 gap-1.5 sm:grid-cols-[repeat(7,minmax(0,1fr))_64px]">
                {weekdayOrder(ws).map((d) => <div key={d} role="columnheader" className="eyebrow py-1 text-center">{WEEKDAY_SHORT[d]}</div>)}
                <div className="eyebrow hidden py-1 text-center sm:block">Week</div>
              </div>
              {weeks.map((w) => {
                const wk = w.map((d) => agg.get(d)).filter(Boolean) as NonNullable<ReturnType<typeof agg.get>>[];
                const c = wk.reduce((s, x) => s + x.completed, 0), r = wk.reduce((s, x) => s + x.completed + x.partial + x.missed, 0);
                return (
                  <div key={w[0]} role="row" className="mb-1.5 grid grid-cols-7 gap-1.5 sm:grid-cols-[repeat(7,minmax(0,1fr))_64px]">
                    {w.map((d) => {
                      const a = agg.get(d);
                      const out = startOfMonth(d) !== month;
                      const resolved = a ? a.completed + a.partial + a.missed : 0;
                      const rate = resolved ? a!.completed / resolved : null;
                      const future = d > today;
                      const isSel = d === selected;
                      return (
                        <button key={d} id={`day-${d}`} role="gridcell" aria-selected={isSel} tabIndex={isSel ? 0 : -1} onClick={() => pick(d)} onKeyDown={(e) => key(e, d)}
                          aria-label={`${longDate(d)}${a && a.scheduled ? `, ${future ? `${a.scheduled} scheduled` : rate == null ? `${a.pending} open` : `${Math.round(rate * 100)} percent completed`}` : ', nothing scheduled'}`}
                          className={cn('flex min-h-[44px] min-w-0 flex-col justify-between rounded-md border p-1.5 text-left transition sm:aspect-[4/3] sm:p-2', isSel ? 'border-accent-strong/60 bg-accent/10' : 'border-line/10 hover:bg-line/5', out && 'opacity-40')}>
                          <span className={cn('text-xs tabular-nums sm:text-sm', d === today ? 'font-semibold text-accent-strong' : 'text-fg/90')}>{Number(d.slice(8))}</span>
                          {a && a.scheduled > 0 && (
                            <span className="block h-1 w-full overflow-hidden rounded bg-line/10" aria-hidden>
                              <span className={cn('block h-full', future ? 'bg-line/25' : 'bg-accent-strong')} style={{ width: future ? '100%' : `${(rate ?? 0) * 100}%` }} />
                            </span>
                          )}
                        </button>
                      );
                    })}
                    <div className="hidden items-center justify-center text-xs tabular-nums text-muted sm:flex">{r ? `${c}/${r}` : '–'}</div>
                  </div>
                );
              })}
            </div>
            <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1 border-t border-line/10 pt-3 text-xs text-muted sm:hidden" aria-label="Weekly summaries">
              {weeks.map((w) => { const wk = w.map((d) => agg.get(d)).filter(Boolean) as NonNullable<ReturnType<typeof agg.get>>[]; const c = wk.reduce((s, x) => s + x.completed, 0), r = wk.reduce((s, x) => s + x.completed + x.partial + x.missed, 0); return <li key={w[0]} className="flex justify-between"><span>{w[0].slice(5).replace('-', '/')}</span><span className="tabular-nums">{r ? `${c}/${r}` : '–'}</span></li>; })}
            </ul>
          </section>
          <CurrentIslamicMonth monthNumber={hijri?.month ?? null} hijriYear={hijri?.year ?? null} timeZone={prayerTimezone} />
          </div>

          <section aria-label="Selected date" className="card min-w-0 p-5 lg:sticky lg:top-24">
            <div className="flex items-start justify-between gap-3">
              <div><p className="eyebrow">{selected === today ? 'Today' : selected > today ? 'Upcoming' : 'History'}</p><h2 className="serif mt-1 text-2xl leading-tight">{longDate(selected)}</h2></div>
              <div className="flex"><button onClick={() => pick(addDays(selected, -1))} aria-label="Previous day" className="rounded-md p-2 hover:bg-line/5"><ChevronLeft className="h-4 w-4" /></button><button onClick={() => pick(addDays(selected, 1))} aria-label="Next day" className="rounded-md p-2 hover:bg-line/5"><ChevronRight className="h-4 w-4" /></button></div>
            </div>
            {items.length === 0 ? <div className="mt-5"><EmptyState title="Nothing scheduled" /></div> : (
              <>
                {editable && pctDone !== null && (
                  <div className="mt-4"><div className="flex items-baseline justify-between"><span className="serif text-3xl tabular-nums text-accent-strong">{pctDone}%</span><span className="text-xs text-muted">{sel!.completed} of {denom}</span></div><div className="mt-2 h-1.5 overflow-hidden rounded bg-line/10"><div className="h-full bg-accent-strong transition-all duration-500" style={{ width: `${pctDone}%` }} /></div></div>
                )}
                <div className="mt-5 space-y-5">
                  {GROUPS.map((g) => { const rows = items.filter((i) => g.state.includes(i.cell.state)); if (!rows.length) return null; return (
                    <div key={g.label}><h3 className="eyebrow mb-2">{g.label} · {rows.length}</h3>
                      <ul className="space-y-2">{rows.map((i) => editable ? <HabitRow key={i.habit.id} habit={i.habit} date={selected} cell={i.cell} weekly={i.weekly} withTimer={selected === today} /> : (
                        <li key={i.habit.id} className="flex items-center justify-between rounded-lg border border-line/10 px-4 py-3 text-sm"><span className="truncate">{i.habit.name}</span><span className="text-xs text-muted">{latest(i.habit.id)?.reminder_time ?? ''}</span></li>
                      ))}</ul>
                    </div>); })}
                </div>
                {editable && <p className="mt-5 text-xs text-muted">Records for this date can be corrected above. Changes update your analytics and streaks.</p>}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
