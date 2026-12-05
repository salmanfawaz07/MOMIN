'use client';
import { Flame, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { deleteHabit } from '@/app/actions';
import { useApp } from '@/components/data';
import { HabitFormDialog } from '@/components/habit-form';
import { HabitRow } from '@/components/habit-controls';
import { Button, ConfirmDialog, EmptyState, ErrorState, ProgressRing, Skeleton, useToast } from '@/components/ui';
import { addDays, hijriDateIn, longDate, startOfWeek, WEEKDAY_SHORT, dow } from '@/lib/dates.ts';
import { habitDayStates, weeklyDone, type DayCell } from '@/lib/schedule.ts';
import type { Habit } from '@/lib/types';
import { cn } from '@/lib/utils';
import { IslamicDashboard } from '@/components/islamic-dashboard';
import { minutesOfTime, prayerTimeFor } from '@/lib/prayer-times';

export default function HomePage() {
  const { profile, habits, versionsBy, compsBy, today, now, loading, error, reload, history, overall, latest, fmtDate, prayerTimes } = useApp();
  const [editing, setEditing] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState<Habit | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const toast = useToast();
  const openForm = (id: string | null) => { setEditing(id); setOpen(true); };
  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    const result = await deleteHabit(deleting.id);
    setDeleteBusy(false);
    if (!result.ok) { toast('error', result.error); return; }
    setDeleting(null);
    await reload('all');
    toast('ok', 'Habit removed; completion history preserved');
  };

  const items = useMemo(() => {
    const out: { habit: Habit; cell: DayCell; weekly: { done: number; target: number } | null }[] = [];
    for (const h of habits) {
      const vs = versionsBy.get(h.id) ?? [];
      const comps = compsBy.get(h.id) ?? new Map();
      const cell = habitDayStates(vs, comps, today, today, today, profile.week_start)[0];
      if (cell.state === 'none') continue;
      const v = latest(h.id);
      const weekly = v?.recurrence_type === 'weekly_target' ? { done: weeklyDone(comps, today, profile.week_start), target: v.weekly_target ?? 1 } : null;
      out.push({ habit: h, cell, weekly });
    }
    const timeFor = (habit: Habit) => prayerTimeFor(prayerTimes, habit.prayer_key) ?? latest(habit.id)?.reminder_time;
    return out.sort((a, b) => {
      const aTime = minutesOfTime(timeFor(a.habit)) ?? Number.POSITIVE_INFINITY;
      const bTime = minutesOfTime(timeFor(b.habit)) ?? Number.POSITIVE_INFINITY;
      return aTime - bTime || a.habit.name.localeCompare(b.habit.name);
    });
  }, [habits, versionsBy, compsBy, today, profile.week_start, latest, prayerTimes]);

  const total = items.length;
  const completed = items.filter((i) => i.cell.state === 'completed').length;
  const partial = items.filter((i) => i.cell.state === 'partial').length;
  const remaining = total - completed;
  const ratio = total ? completed / total : 0;
  const hijri = useMemo(() => hijriDateIn(profile.timezone, now), [profile.timezone, now]);

  const week = useMemo(() => { const ws = startOfWeek(today, profile.week_start); const by = new Map(history.days.map((d) => [d.date, d])); return Array.from({ length: 7 }, (_, i) => { const date = addDays(ws, i); return { date, agg: by.get(date) }; }); }, [today, profile.week_start, history]);
  const recent = useMemo(() => {
    const all: { habit: Habit; date: string }[] = [];
    compsBy.forEach((m, id) => { const h = habits.find((x) => x.id === id); if (h) m.forEach((c) => { if (c.status === 'completed') all.push({ habit: h, date: c.local_date }); }); });
    return all.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, 5);
  }, [compsBy, habits]);

  if (error) return <ErrorState message={error} onRetry={() => reload('all')} />;
  return (
    <div className="animate-rise space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Welcome back · {longDate(today)}</p>
          {hijri && <p className="mt-1 text-sm font-medium text-accent-strong" aria-label={`Islamic date ${hijri.day} ${hijri.monthName} ${hijri.year} AH`}>
            {hijri.day} {hijri.monthName} {hijri.year} AH
          </p>}
          <h1 className="serif mt-1.5 text-4xl sm:text-5xl"><span className="text-muted/60">Good to see you,</span> {profile.display_name}</h1>
        </div>
        <Button variant="primary" onClick={() => openForm(null)}><Plus className="h-4 w-4" aria-hidden />Add habit</Button>
      </div>
      <IslamicDashboard showTemplates={habits.length === 0} />

      {loading ? (
        <div className="grid gap-6 lg:grid-cols-3"><Skeleton className="h-44 lg:col-span-2" /><Skeleton className="h-44" /><Skeleton className="h-72 lg:col-span-2" /><Skeleton className="h-72" /></div>
      ) : (
        <div className="grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-3">
          <section aria-label="Daily progress" className="card min-w-0 grid grid-cols-1 gap-5 p-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center sm:gap-8 sm:p-6 lg:col-span-2">
            <div className="justify-self-center sm:justify-self-start">
              <ProgressRing value={ratio} size={120} stroke={7}><span className="serif text-4xl tabular-nums">{Math.round(ratio * 100)}<span className="text-lg text-muted">%</span></span></ProgressRing>
            </div>
            <dl className="grid min-w-0 grid-cols-3 gap-2 text-center sm:gap-4 sm:text-left">
              {[['Completed', completed], ['Remaining', remaining], ['Scheduled', total]].map(([k, v]) => (
                <div key={k as string} className="min-w-0"><dd className="serif text-3xl tabular-nums sm:text-4xl">{v}</dd><dt className="eyebrow mt-1 text-[9px] sm:text-[11px]">{k}</dt></div>
              ))}
            </dl>
            {partial > 0 && <p className="basis-full text-xs text-muted">{partial} partially completed</p>}
          </section>

          <section aria-label="Current streak" className="card min-w-0 p-6">
            <div className="flex items-center gap-2 text-muted"><Flame className="h-4 w-4 text-accent-strong" aria-hidden /><span className="eyebrow">Current streak</span></div>
            <p className="serif mt-3 text-5xl tabular-nums text-accent-strong">{overall.current}<span className="ml-2 text-base text-muted">{overall.current === 1 ? 'day' : 'days'}</span></p>
            <p className="mt-2 text-xs text-muted">Longest {overall.longest} {overall.longest === 1 ? 'day' : 'days'}</p>
          </section>

          <section aria-label="Today's habits" className="min-w-0 space-y-3 lg:col-span-2">
            {habits.length === 0 ? (
              <EmptyState title="No habits yet" action={<Button variant="primary" onClick={() => openForm(null)}>Add habit</Button>} />
            ) : total === 0 ? (
              <EmptyState title="Nothing scheduled today" />
            ) : (
              <ul className="space-y-2.5">{items.map((i) => <HabitRow key={i.habit.id} habit={i.habit} date={today} cell={i.cell} weekly={i.weekly} onEdit={(h) => openForm(h.id)} onDelete={setDeleting} />)}</ul>
            )}
          </section>

          <div className="min-w-0 space-y-6">
            <section aria-label="This week" className="card min-w-0 p-5">
              <h2 className="eyebrow mb-4">This week</h2>
              <ol className="grid min-w-0 grid-cols-7 gap-1.5">
                {week.map(({ date, agg }) => {
                  const resolved = agg ? agg.completed + agg.partial + agg.missed : 0;
                  const r = resolved ? agg!.completed / resolved : null;
                  const future = date > today;
                  return (
                    <li key={date} className="flex flex-col items-center gap-1.5" aria-label={`${fmtDate(date)}: ${future ? 'upcoming' : r == null ? 'nothing scheduled' : `${Math.round(r * 100)} percent`}`}>
                      <span className="text-[10px] uppercase text-muted">{WEEKDAY_SHORT[dow(date)].slice(0, 2)}</span>
                      <span className="flex h-16 w-full items-end overflow-hidden rounded bg-line/5"><span className={cn('w-full rounded transition-all duration-500', date === today ? 'bg-accent-strong' : 'bg-accent-strong/75')} style={{ height: `${future || r == null ? 0 : Math.max(r * 100, 4)}%` }} /></span>
                      <span className={cn('text-[11px] tabular-nums', date === today ? 'text-accent-strong' : 'text-muted')}>{date.slice(8)}</span>
                    </li>
                  );
                })}
              </ol>
            </section>
            <section aria-label="Recently completed" className="card min-w-0 p-5">
              <h2 className="eyebrow mb-3">Recently completed</h2>
              {recent.length === 0 ? <p className="text-sm text-muted">Nothing completed yet.</p> : (
                <ul className="divide-y divide-line/10">{recent.map((r, i) => <li key={i} className="flex items-center justify-between gap-3 py-2 text-sm"><span className="truncate">{r.habit.name}</span><span className="shrink-0 text-xs tabular-nums text-muted">{fmtDate(r.date)}</span></li>)}</ul>
              )}
            </section>
          </div>
        </div>
      )}
      <HabitFormDialog habitId={editing} open={open} onClose={() => setOpen(false)} />
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} onConfirm={confirmDelete} loading={deleteBusy} danger title="Delete habit" confirmLabel="Delete"
        message={<>Remove <span className="text-fg">{deleting?.name}</span>? Completion history and prayer records will be preserved, and the habit will be moved to Archived.</>} />
    </div>
  );
}
