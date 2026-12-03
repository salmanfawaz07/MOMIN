'use client';
import { Archive, MoreHorizontal, Pause, Pencil, Play, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { deleteHabit, setHabitStatus } from '@/app/actions';
import { useApp } from '@/components/data';
import { HabitFormDialog } from '@/components/habit-form';
import { Button, ConfirmDialog, EmptyState, ErrorState, Input, Popover, Segmented, Select, Skeleton, useToast } from '@/components/ui';
import { formatTime, WEEKDAY_SHORT, weekdayOrder } from '@/lib/dates.ts';
import { HabitIcon } from '@/lib/icons';
import { habitStreak, type ScheduleVersion } from '@/lib/schedule.ts';
import type { Habit } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Goals } from '@/components/goals';
import { minutesOfTime, prayerTimeFor } from '@/lib/prayer-times';

function scheduleSummary(v: ScheduleVersion | null, weekStart: number) {
  if (!v) return '';
  switch (v.recurrence_type) {
    case 'daily': return 'Every day';
    case 'weekdays': return weekdayOrder(weekStart).filter((d) => v.selected_days.includes(d)).map((d) => WEEKDAY_SHORT[d]).join(', ');
    case 'weekly_target': return `${v.weekly_target}× per week`;
    case 'custom': return `Every ${v.interval_days} days`;
  }
}

export default function HabitsPage() {
  const { habits, categories, versionsBy, compsBy, profile, today, loading, error, reload, latest, fmtDate, prayerTimes } = useApp();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [status, setStatus] = useState<'active' | 'paused' | 'archived'>('active');
  const [editing, setEditing] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [del, setDel] = useState<Habit | null>(null);
  const [busy, setBusy] = useState(false);
  const [section, setSection] = useState<'habits'|'goals'>('habits');

  const list = useMemo(() => habits
    .filter((h) => h.status === status && (!cat || (cat === '__none' ? !h.category_id : h.category_id === cat)) && (!q.trim() || (h.name + ' ' + h.description).toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => {
      const aTime = minutesOfTime(prayerTimeFor(prayerTimes, a.prayer_key) ?? latest(a.id)?.reminder_time) ?? Number.POSITIVE_INFINITY;
      const bTime = minutesOfTime(prayerTimeFor(prayerTimes, b.prayer_key) ?? latest(b.id)?.reminder_time) ?? Number.POSITIVE_INFINITY;
      return aTime - bTime || a.name.localeCompare(b.name);
    }), [habits, status, cat, q, prayerTimes, latest]);
  const streaks = useMemo(() => new Map(list.map((h) => [h.id, habitStreak(versionsBy.get(h.id) ?? [], compsBy.get(h.id) ?? new Map(), today, profile.week_start)])), [list, versionsBy, compsBy, today, profile.week_start]);
  const counts = useMemo(() => ({ active: habits.filter((h) => h.status === 'active').length, paused: habits.filter((h) => h.status === 'paused').length, archived: habits.filter((h) => h.status === 'archived').length }), [habits]);

  const change = async (h: Habit, s: Habit['status'], msg: string) => {
    const r = await setHabitStatus(h.id, s);
    if (!r.ok) { toast('error', r.error); return; }
    await reload('habits'); toast('ok', msg);
  };
  const confirmDelete = async () => {
    if (!del) return; setBusy(true);
    const r = await deleteHabit(del.id); setBusy(false);
    if (!r.ok) { toast('error', r.error); return; }
    setDel(null); await reload('all'); toast('ok', 'Habit deleted');
  };
  const open = (id: string | null) => { setEditing(id); setFormOpen(true); };

  if (error) return <ErrorState message={error} onRetry={() => reload('all')} />;
  return (
    <div className="animate-rise min-w-0 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="serif text-4xl sm:text-5xl">Habits</h1>
        <Button variant="primary" onClick={() => open(null)}><Plus className="h-4 w-4" aria-hidden />Add habit</Button>
      </div>
      <Segmented label="Habits section" value={section} onChange={setSection} options={[{ value:'habits', label:'My Habits' }, { value:'goals', label:'My Goals' }]} />
      {section === 'goals' ? <Goals /> : <>
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" aria-hidden /><Input aria-label="Search habits" type="search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" /></div>
        <Select aria-label="Filter by category" value={cat} onChange={(e) => setCat(e.target.value)} className="w-auto min-w-[160px]"><option value="">All categories</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}<option value="__none">Uncategorised</option></Select>
        <Segmented label="Status" value={status} onChange={setStatus} options={[{ value: 'active', label: `Active ${counts.active}` }, { value: 'paused', label: `Paused ${counts.paused}` }, { value: 'archived', label: `Archived ${counts.archived}` }]} />
      </div>

      {loading ? <div className="grid gap-4 md:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-36" />)}</div>
        : list.length === 0 ? (
          habits.length === 0 ? <EmptyState title="No habits yet" action={<Button variant="primary" onClick={() => open(null)}>Add habit</Button>} />
            : <EmptyState title="No matching habits" action={<Button onClick={() => { setQ(''); setCat(''); }}>Clear filters</Button>} />
        ) : (
          <ul className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
            {list.map((h) => {
              const s = streaks.get(h.id)!;
              const v = latest(h.id);
              const category = categories.find((c) => c.id === h.category_id)?.name;
              const prayerTime = prayerTimeFor(prayerTimes, h.prayer_key);
              return (
                <li key={h.id} className={cn('card min-w-0 flex flex-col gap-4 p-5', h.status !== 'active' && 'opacity-80')}>
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line/10 bg-line/5 text-accent-strong"><HabitIcon name={h.icon} className="h-4 w-4" /></span>
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate font-sans text-base font-semibold">{h.name}</h2>
                      {h.description && <p className="mt-0.5 line-clamp-2 text-sm text-muted">{h.description}</p>}
                    </div>
                    <Popover label={`Actions for ${h.name}`} trigger={({ toggle, ref, open: o }) => <button ref={ref} onClick={toggle} aria-haspopup="menu" aria-expanded={o} aria-label={`Actions for ${h.name}`} className="rounded-md p-2 text-muted hover:bg-line/5 hover:text-fg"><MoreHorizontal className="h-4 w-4" /></button>}>
                      {(close) => {
                        const item = (Icon: typeof Pencil, label: string, fn: () => void, danger?: boolean) => <button role="menuitem" onClick={() => { close(); fn(); }} className={cn('flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm hover:bg-line/5', danger && 'text-danger')}><Icon className="h-3.5 w-3.5" aria-hidden />{label}</button>;
                        return <>
                          {item(Pencil, 'Edit', () => open(h.id))}
                          {h.status === 'active' && item(Pause, 'Pause', () => change(h, 'paused', 'Habit paused'))}
                          {h.status === 'paused' && item(Play, 'Resume', () => change(h, 'active', 'Habit resumed'))}
                          {h.status !== 'archived' ? item(Archive, 'Archive', () => change(h, 'archived', 'Habit archived')) : item(RotateCcw, 'Restore', () => change(h, 'active', 'Habit restored'))}
                          {item(Trash2, 'Delete', () => setDel(h), true)}
                        </>;
                      }}
                    </Popover>
                  </div>
                  <dl className="grid min-w-0 grid-cols-3 gap-3 border-t border-line/10 pt-4 text-sm">
                    <div><dt className="eyebrow">Schedule</dt><dd className="mt-1">{scheduleSummary(v, profile.week_start)}</dd></div>
                    <div><dt className="eyebrow">Type</dt><dd className="mt-1 capitalize">{h.habit_type}{h.target_value ? <span className="text-muted"> · {h.target_value}{h.habit_type === 'duration' ? ' min' : h.unit ? ` ${h.unit}` : ''}</span> : null}</dd></div>
                    <div><dt className="eyebrow">Streak</dt><dd className="mt-1 tabular-nums">{s.current} <span className="text-muted">/ {s.longest} {s.unit === 'week' ? 'wk' : 'd'}</span></dd></div>
                  </dl>
                  {(category || v?.end_date || h.prayer_key || v?.reminder_time) && <p className="text-xs text-muted">{[category, h.prayer_key ? `${h.prayer_key} · ${prayerTime ? formatTime(prayerTime, true) : 'time unavailable'}` : v?.reminder_time ? formatTime(v.reminder_time, true) : null, v?.end_date ? `Ends ${fmtDate(v.end_date)}` : null].filter(Boolean).join(' · ')}</p>}
                </li>
              );
            })}
          </ul>
        )}
      <HabitFormDialog habitId={editing} open={formOpen} onClose={() => setFormOpen(false)} />
      </>}
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} onConfirm={confirmDelete} loading={busy} danger title="Delete habit" confirmLabel="Delete"
        message={<>Delete <span className="text-fg">{del?.name}</span> and all of its completion records? This cannot be undone. Archive it instead to keep its history.</>} />
    </div>
  );
}
