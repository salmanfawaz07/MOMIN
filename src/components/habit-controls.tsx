'use client';
import { Check, Minus, Pencil, Play, Plus, Square, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useApp } from './data';
import { Input } from './ui';
import { HabitIcon } from '@/lib/icons';
import { prayerTimeFor } from '@/lib/prayer-times';
import { formatTime, type YMD } from '@/lib/dates.ts';
import type { DayCell } from '@/lib/schedule.ts';
import type { Habit } from '@/lib/types';
import { cn, fmtDuration } from '@/lib/utils';

const TKEY = 'momin-timers';
const readTimers = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(TKEY) || '{}'); } catch { return {}; } };
const writeTimers = (t: Record<string, number>) => { try { localStorage.setItem(TKEY, JSON.stringify(t)); } catch { /* ignore */ } };

function Stepper({ habit, value, onCommit, disabled }: { habit: Habit; value: number; onCommit: (v: number) => void; disabled?: boolean }) {
  const [draft, setDraft] = useState(value);
  const pending = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const commit = useRef(onCommit);
  commit.current = onCommit;
  useEffect(() => { if (pending.current === null) setDraft(value); }, [value]);
  useEffect(() => () => { clearTimeout(timer.current); if (pending.current !== null) commit.current(pending.current); }, []);
  const change = (v: number) => {
    const nv = Math.max(0, Math.round(v * 1000) / 1000);
    setDraft(nv); pending.current = nv; clearTimeout(timer.current);
    timer.current = setTimeout(() => { const p = pending.current; pending.current = null; if (p !== null) commit.current(p); }, 500);
  };
  const flush = () => { clearTimeout(timer.current); const p = pending.current; pending.current = null; if (p !== null) commit.current(p); };
  return (
    <div className="flex items-center gap-1">
      <button type="button" disabled={disabled} onClick={() => change(draft - habit.increment)} aria-label={`Decrease ${habit.name}`} className="flex h-9 w-9 items-center justify-center rounded-md border border-line/15 hover:bg-line/5 disabled:opacity-40"><Minus className="h-4 w-4" /></button>
      <Input aria-label={`${habit.name} value`} type="number" inputMode="decimal" min={0} step="any" value={Number.isFinite(draft) ? draft : 0} onChange={(e) => change(Number(e.target.value))} onBlur={flush} onKeyDown={(e) => e.key === 'Enter' && flush()} className="h-9 w-20 px-2 text-center tabular-nums" />
      <button type="button" disabled={disabled} onClick={() => change(draft + habit.increment)} aria-label={`Increase ${habit.name}`} className="flex h-9 w-9 items-center justify-center rounded-md border border-line/15 hover:bg-line/5 disabled:opacity-40"><Plus className="h-4 w-4" /></button>
    </div>
  );
}

function DurationControl({ habit, seconds, onCommit, withTimer }: { habit: Habit; seconds: number; onCommit: (s: number) => void; withTimer: boolean }) {
  const [start, setStart] = useState<number | null>(null);
  const [, tick] = useState(0);
  const [minutes, setMinutes] = useState(String(Math.round((seconds / 60) * 100) / 100));
  useEffect(() => { setStart(readTimers()[habit.id] ?? null); }, [habit.id]);
  useEffect(() => { setMinutes(String(Math.round((seconds / 60) * 100) / 100)); }, [seconds]);
  useEffect(() => { if (start == null) return; const t = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(t); }, [start]);
  const elapsed = start ? Math.max(0, Math.floor((Date.now() - start) / 1000)) : 0;
  const begin = () => { const now = Date.now(); writeTimers({ ...readTimers(), [habit.id]: now }); setStart(now); };
  const stop = () => { const t = readTimers(); delete t[habit.id]; writeTimers(t); setStart(null); onCommit(Math.min(86400, seconds + elapsed)); };
  const commitManual = () => { const m = Number(minutes); if (Number.isFinite(m) && m >= 0 && Math.round(m * 60) !== seconds) onCommit(Math.min(86400, Math.round(m * 60))); };
  return (
    <div className="flex items-center gap-2">
      {start != null ? <span className="min-w-[64px] text-right font-medium tabular-nums text-accent-strong" aria-live="off">{fmtDuration(seconds + elapsed)}</span> : (
        <div className="flex items-center gap-1.5"><Input aria-label={`${habit.name} minutes`} type="number" inputMode="decimal" min={0} step="any" value={minutes} onChange={(e) => setMinutes(e.target.value)} onBlur={commitManual} onKeyDown={(e) => e.key === 'Enter' && commitManual()} className="h-9 w-20 px-2 text-center tabular-nums" /><span className="text-xs text-muted">min</span></div>
      )}
      {withTimer && (start == null
        ? <button type="button" onClick={begin} aria-label={`Start timer for ${habit.name}`} className="flex h-9 w-9 items-center justify-center rounded-md border border-line/15 hover:bg-line/5"><Play className="h-4 w-4" /></button>
        : <button type="button" onClick={stop} aria-label={`Stop timer for ${habit.name}`} className="flex h-9 w-9 items-center justify-center rounded-md bg-accent text-accent-ink"><Square className="h-3.5 w-3.5 fill-current" /></button>)}
    </div>
  );
}

export function targetText(h: Habit, c: DayCell['completion']) {
  if (h.habit_type === 'numeric') return `${c?.numeric_value ?? 0} / ${h.target_value}${h.unit ? ` ${h.unit}` : ''}`;
  if (h.habit_type === 'duration') return `${fmtDuration(c?.duration_seconds ?? 0)} / ${h.target_value} min`;
  return null;
}

export function HabitRow({ habit, date, cell, weekly, onEdit, onDelete, withTimer = true }: { habit: Habit; date: YMD; cell: DayCell; weekly?: { done: number; target: number } | null; onEdit?: (h: Habit) => void; onDelete?: (h: Habit) => void; withTimer?: boolean }) {
  const { record, isBusy, latest, categories, prayerTimes } = useApp();
  const busy = isBusy(habit.id, date);
  const c = cell.completion;
  const done = cell.state === 'completed', partial = cell.state === 'partial';
  const toggle = () => record({ habit_id: habit.id, date, done: !done });
  const time = latest(habit.id)?.reminder_time;
  const cat = categories.find((x) => x.id === habit.category_id)?.name;
  const tt = targetText(habit, c);
  const prayerTime = prayerTimeFor(prayerTimes, habit.prayer_key);
  const meta = [cat, habit.prayer_key ? `${habit.prayer_key} · ${prayerTime ? formatTime(prayerTime, true) : 'prayer time'}` : time ? formatTime(time, true) : null, tt, weekly ? `${weekly.done}/${weekly.target} this week` : null, partial ? 'Partial' : null].filter(Boolean);
  return (
    <li className={cn('flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-line/10 bg-surface/65 px-4 py-3.5 shadow-soft backdrop-blur-xl transition', done && 'bg-surface/45')}>
      <button type="button" onClick={toggle} disabled={busy} role="checkbox" aria-checked={done ? true : partial ? 'mixed' : false} aria-label={`${habit.name}: ${done ? 'completed' : partial ? 'partially completed' : 'not completed'}`}
        className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition disabled:opacity-60', done ? 'border-accent-strong bg-accent text-accent-ink' : partial ? 'border-amber-strong bg-amber/15 text-amber-strong' : 'border-line/25 text-transparent hover:border-amber-strong/70 hover:text-amber-strong/60')}>
        <Check className="h-[18px] w-[18px]" strokeWidth={2.5} />
      </button>
      <div className="flex min-w-0 flex-1 basis-40 items-center gap-3">
        <HabitIcon name={habit.icon} className="h-4 w-4 shrink-0 text-accent-strong/80" />
        <div className="min-w-0">
          <p className={cn('truncate font-medium', done && 'text-muted line-through decoration-line/30')}>{habit.name}</p>
          {meta.length > 0 && <p className="truncate text-xs text-muted">{meta.join(' · ')}</p>}
        </div>
      </div>
      <div className="ml-auto flex items-center gap-2">
        {habit.habit_type === 'numeric' && <Stepper habit={habit} value={c?.numeric_value ?? 0} disabled={busy} onCommit={(v) => record({ habit_id: habit.id, date, numeric_value: v })} />}
        {habit.habit_type === 'duration' && <DurationControl habit={habit} seconds={c?.duration_seconds ?? 0} withTimer={withTimer} onCommit={(s) => record({ habit_id: habit.id, date, duration_seconds: s })} />}
        {onEdit && <button type="button" onClick={() => onEdit(habit)} aria-label={`Details and editing for ${habit.name}`} className="rounded-md p-2 text-muted hover:bg-line/5 hover:text-fg"><Pencil className="h-4 w-4" /></button>}
        {onDelete && <button type="button" onClick={() => onDelete(habit)} aria-label={`Delete ${habit.name}`} className="rounded-md p-2 text-muted hover:bg-danger/10 hover:text-danger"><Trash2 className="h-4 w-4" /></button>}
      </div>
    </li>
  );
}
