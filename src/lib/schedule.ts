import { addDays, diffDays, dow, eachDay, startOfWeek, type YMD } from './dates.ts';

export type HabitType = 'checkbox' | 'numeric' | 'duration';
export type Recurrence = 'daily' | 'weekdays' | 'weekly_target' | 'custom';

export interface HabitLite {
  id: string;
  habit_type: HabitType;
  target_value: number | null; // numeric: units; duration: minutes
  threshold: number; // percent of target that counts as complete
  category_id?: string | null;
}
/**
 * Schedules are VERSIONED. Editing, pausing, archiving or restoring a habit appends a new
 * version with effective_from = today, so past dates keep being evaluated with the schedule
 * that applied at the time and history never changes retroactively.
 */
export interface ScheduleVersion {
  habit_id: string;
  effective_from: YMD;
  recurrence_type: Recurrence;
  selected_days: number[];
  weekly_target: number | null;
  interval_days: number | null;
  start_date: YMD;
  end_date: YMD | null;
  active: boolean;
  reminder_time?: string | null;
}
export interface CompletionLite {
  habit_id: string;
  local_date: YMD;
  status: 'completed' | 'partial';
  numeric_value?: number | null;
  duration_seconds?: number | null;
}
export interface WorshipCompletion extends Pick<CompletionLite, 'local_date' | 'status'> {
  prayer_key: string | null;
}

const DAILY_PRAYERS = new Set(['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']);

export function dailyWorshipStreak(completions: WorshipCompletion[], today: YMD): { current: number; longest: number } {
  const byDate = new Map<YMD, { prayers: Set<string>; habit: boolean }>();
  for (const completion of completions) {
    if (completion.status !== 'completed') continue;
    const day = byDate.get(completion.local_date) ?? { prayers: new Set<string>(), habit: false };
    if (completion.prayer_key && DAILY_PRAYERS.has(completion.prayer_key)) day.prayers.add(completion.prayer_key);
    else if (!completion.prayer_key) day.habit = true;
    byDate.set(completion.local_date, day);
  }
  const qualifies = (date: YMD) => {
    const day = byDate.get(date);
    return !!day?.habit && [...DAILY_PRAYERS].every((prayer) => day.prayers.has(prayer));
  };
  const completedDays = [...byDate.keys()].filter(qualifies).sort();
  let longest = 0;
  let run = 0;
  let previous: YMD | null = null;
  for (const date of completedDays) {
    run = previous && diffDays(date, previous) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = date;
  }
  let current = 0;
  let date = qualifies(today) ? today : addDays(today, -1);
  while (qualifies(date)) {
    current++;
    date = addDays(date, -1);
  }
  return { current, longest };
}
/** completed / partial / missed come from records; pending = scheduled today, open; upcoming = future; none = not scheduled */
export type DayState = 'completed' | 'partial' | 'missed' | 'pending' | 'upcoming' | 'none';
export interface DayCell { date: YMD; state: DayState; completion?: CompletionLite }

export const sortVersions = (v: ScheduleVersion[]) => [...v].sort((a, b) => (a.effective_from < b.effective_from ? -1 : a.effective_from > b.effective_from ? 1 : 0));

export function versionFor(sorted: ScheduleVersion[], date: YMD): ScheduleVersion | null {
  for (let i = sorted.length - 1; i >= 0; i--) if (sorted[i].effective_from <= date) return sorted[i];
  return null;
}

export function isScheduledOn(v: ScheduleVersion | null, date: YMD): boolean {
  if (!v || !v.active) return false;
  if (date < v.start_date) return false;
  if (v.end_date && date > v.end_date) return false;
  switch (v.recurrence_type) {
    case 'daily':
    case 'weekly_target':
      return true;
    case 'weekdays':
      return v.selected_days.includes(dow(date));
    case 'custom': {
      const n = v.interval_days ?? 1;
      return n > 0 && diffDays(date, v.start_date) % n === 0;
    }
  }
}

/** Derive a completion status from a recorded value. Returns null when nothing is recorded. */
export function statusFromValue(habit: Pick<HabitLite, 'habit_type' | 'target_value' | 'threshold'>, value: { numeric_value?: number | null; duration_seconds?: number | null; done?: boolean }): 'completed' | 'partial' | null {
  if (habit.habit_type === 'checkbox') return value.done ? 'completed' : null;
  const amount = habit.habit_type === 'numeric' ? value.numeric_value ?? 0 : (value.duration_seconds ?? 0) / 60;
  if (!(amount > 0)) return null;
  const target = habit.target_value ?? 0;
  if (!(target > 0)) return 'completed';
  return (amount / target) * 100 >= habit.threshold - 1e-9 ? 'completed' : 'partial';
}

export function weeklyDone(comps: Map<YMD, CompletionLite>, date: YMD, weekStart: number): number {
  const ws = startOfWeek(date, weekStart);
  let n = 0;
  for (let i = 0; i < 7; i++) if (comps.get(addDays(ws, i))?.status === 'completed') n++;
  return n;
}

export function habitDayStates(versions: ScheduleVersion[], comps: Map<YMD, CompletionLite>, from: YMD, to: YMD, today: YMD, weekStart: number): DayCell[] {
  const vs = sortVersions(versions);
  const days = eachDay(from, to);
  const cells: DayCell[] = [];
  const idx = new Map<YMD, number>();
  for (const date of days) {
    idx.set(date, cells.length);
    const c = comps.get(date);
    if (c) { cells.push({ date, state: c.status, completion: c }); continue; }
    const v = versionFor(vs, date);
    if (!isScheduledOn(v, date) || v!.recurrence_type === 'weekly_target') { cells.push({ date, state: 'none' }); continue; }
    cells.push({ date, state: date > today ? 'upcoming' : date === today ? 'pending' : 'missed' });
  }
  // Weekly-target habits are judged per week rather than per day.
  const weeks = new Set(days.map((d) => startOfWeek(d, weekStart)));
  weeks.forEach((ws) => {
    const we = addDays(ws, 6);
    const win = eachDay(ws, we).filter((d) => { const v = versionFor(vs, d); return v?.recurrence_type === 'weekly_target' && isScheduledOn(v, d); });
    if (!win.length) return;
    const lastV = versionFor(vs, win[win.length - 1])!;
    const target = lastV.weekly_target ?? 1;
    const done = weeklyDone(comps, ws, weekStart);
    const open = win.filter((d) => !comps.has(d));
    if (we < today) {
      let missing = Math.max(0, target - done);
      for (let i = open.length - 1; i >= 0 && missing > 0; i--, missing--) {
        const k = idx.get(open[i]);
        if (k !== undefined) cells[k] = { date: open[i], state: 'missed' };
      }
    } else if (done < target) {
      for (const d of open) {
        const k = idx.get(d);
        if (k === undefined) continue;
        if (d === today) cells[k] = { date: d, state: 'pending' };
        else if (d > today) cells[k] = { date: d, state: 'upcoming' };
      }
    }
  });
  return cells;
}

export interface Streak { current: number; longest: number; unit: 'day' | 'week' }

export function habitStreak(versions: ScheduleVersion[], comps: Map<YMD, CompletionLite>, today: YMD, weekStart: number): Streak {
  const vs = sortVersions(versions);
  if (!vs.length) return { current: 0, longest: 0, unit: 'day' };
  let start = vs.reduce((m, v) => (v.start_date < m ? v.start_date : m), vs[0].start_date);
  comps.forEach((_, d) => { if (d < start) start = d; });
  const floor = addDays(today, -1830);
  if (start < floor) start = floor;
  if (start > today) return { current: 0, longest: 0, unit: 'day' };
  const last = vs[vs.length - 1];
  if (last.recurrence_type === 'weekly_target') {
    let run = 0, longest = 0;
    for (let ws = startOfWeek(start, weekStart); ws <= today; ws = addDays(ws, 7)) {
      const we = addDays(ws, 6);
      const v = versionFor(vs, we < today ? we : today);
      if (!v || v.recurrence_type !== 'weekly_target' || !v.active) continue;
      if (v.end_date && v.end_date < ws) continue;
      const done = weeklyDone(comps, ws, weekStart);
      const target = v.weekly_target ?? 1;
      if (done >= target) { run++; longest = Math.max(longest, run); }
      else if (we < today) run = 0;
    }
    return { current: run, longest, unit: 'week' };
  }
  let run = 0, longest = 0;
  for (const c of habitDayStates(vs, comps, start, today, today, weekStart)) {
    if (c.state === 'completed') { run++; longest = Math.max(longest, run); }
    else if (c.state === 'partial' || c.state === 'missed') run = 0;
  }
  return { current: run, longest, unit: 'day' };
}

export interface DayAgg { date: YMD; scheduled: number; completed: number; partial: number; missed: number; pending: number }

export function aggregateDays(habits: HabitLite[], versionsBy: Map<string, ScheduleVersion[]>, compsBy: Map<string, Map<YMD, CompletionLite>>, from: YMD, to: YMD, today: YMD, weekStart: number) {
  const days = new Map<YMD, DayAgg>();
  for (const d of eachDay(from, to)) days.set(d, { date: d, scheduled: 0, completed: 0, partial: 0, missed: 0, pending: 0 });
  const byHabit = new Map<string, DayCell[]>();
  for (const h of habits) {
    const cells = habitDayStates(versionsBy.get(h.id) ?? [], compsBy.get(h.id) ?? new Map(), from, to, today, weekStart);
    byHabit.set(h.id, cells);
    for (const c of cells) {
      if (c.state === 'none') continue;
      const a = days.get(c.date)!;
      a.scheduled++;
      if (c.state === 'completed') a.completed++;
      else if (c.state === 'partial') a.partial++;
      else if (c.state === 'missed') a.missed++;
      else a.pending++;
    }
  }
  return { days: [...days.values()], byHabit };
}

/** Day streaks: a day counts when every scheduled occurrence that day was completed. Days with nothing scheduled
 *  (or still open today) neither extend nor break the streak. */
export function overallStreaks(days: DayAgg[], today: YMD): { current: number; longest: number } {
  let run = 0, longest = 0;
  for (const d of days) {
    if (d.date > today) break;
    const resolved = d.completed + d.partial + d.missed;
    if (resolved === 0 || d.pending > 0) continue;
    if (d.partial === 0 && d.missed === 0) { run++; longest = Math.max(longest, run); } else run = 0;
  }
  return { current: run, longest };
}
