import { addDays, dow, startOfMonth, startOfWeek, type YMD } from './dates.ts';
import type { DayAgg, DayCell, HabitLite } from './schedule.ts';

type Counts = { completed: number; partial: number; missed: number };
/** Completion rate over occurrences that are resolved (completed, partial or missed). Pending/upcoming/unscheduled are never counted as missed. */
export const rateOf = (a: Counts): number | null => {
  const d = a.completed + a.partial + a.missed;
  return d ? a.completed / d : null;
};
export function summarize(days: DayAgg[]) {
  const t = days.reduce((s, d) => ({ completed: s.completed + d.completed, partial: s.partial + d.partial, missed: s.missed + d.missed }), { completed: 0, partial: 0, missed: 0 });
  return { ...t, resolved: t.completed + t.partial + t.missed, rate: rateOf(t) };
}
export interface Bucket extends Counts { key: string; start: YMD; rate: number | null }
export function bucketDays(days: DayAgg[], kind: 'day' | 'week' | 'month', weekStart: number): Bucket[] {
  const m = new Map<string, Bucket>();
  for (const d of days) {
    const start = kind === 'day' ? d.date : kind === 'week' ? startOfWeek(d.date, weekStart) : startOfMonth(d.date);
    const b = m.get(start) ?? { key: start, start, completed: 0, partial: 0, missed: 0, rate: null };
    b.completed += d.completed; b.partial += d.partial; b.missed += d.missed;
    m.set(start, b);
  }
  return [...m.values()].sort((a, b) => (a.start < b.start ? -1 : 1)).map((b) => ({ ...b, rate: rateOf(b) }));
}
export function weekdayVsWeekend(days: DayAgg[]) {
  const wd: Counts = { completed: 0, partial: 0, missed: 0 }, we: Counts = { completed: 0, partial: 0, missed: 0 };
  for (const d of days) { const t = [0, 6].includes(dow(d.date)) ? we : wd; t.completed += d.completed; t.partial += d.partial; t.missed += d.missed; }
  return { weekday: { ...wd, rate: rateOf(wd) }, weekend: { ...we, rate: rateOf(we) } };
}
export interface HabitStat extends Counts { habitId: string; resolved: number; rate: number | null; recentMisses: number }
export function habitStats(habits: HabitLite[], byHabit: Map<string, DayCell[]>, from: YMD, to: YMD): HabitStat[] {
  return habits.map((h) => {
    const c: Counts = { completed: 0, partial: 0, missed: 0 };
    const cells = (byHabit.get(h.id) ?? []).filter((x) => x.date >= from && x.date <= to);
    for (const x of cells) if (x.state === 'completed' || x.state === 'partial' || x.state === 'missed') c[x.state]++;
    let recentMisses = 0;
    const resolved = cells.filter((x) => ['completed', 'partial', 'missed'].includes(x.state));
    for (let i = resolved.length - 1; i >= 0 && resolved[i].state === 'missed'; i--) recentMisses++;
    return { habitId: h.id, ...c, resolved: c.completed + c.partial + c.missed, rate: rateOf(c), recentMisses };
  });
}
export function categoryStats(stats: HabitStat[], habits: HabitLite[]) {
  const by = new Map(habits.map((h) => [h.id, h.category_id ?? null]));
  const m = new Map<string | null, Counts>();
  for (const s of stats) {
    const k = by.get(s.habitId) ?? null;
    const c = m.get(k) ?? { completed: 0, partial: 0, missed: 0 };
    c.completed += s.completed; c.partial += s.partial; c.missed += s.missed;
    m.set(k, c);
  }
  return [...m.entries()].map(([categoryId, c]) => ({ categoryId, ...c, rate: rateOf(c) })).filter((x) => x.rate !== null);
}
/** 0..4 intensity, 0 = scheduled but nothing completed, -1 = nothing scheduled/resolved */
export function heatLevel(d: DayAgg | undefined): number {
  if (!d) return -1;
  const r = rateOf(d);
  if (r === null) return -1;
  return r >= 1 ? 4 : r >= 0.75 ? 3 : r >= 0.5 ? 2 : r > 0 ? 1 : 0;
}
export const mostConsistent = (s: HabitStat[], min = 3) => s.filter((x) => x.resolved >= min && x.rate !== null).sort((a, b) => (b.rate! - a.rate!) || b.resolved - a.resolved).slice(0, 5);
export const needsAttention = (s: HabitStat[], min = 3) => s.filter((x) => x.resolved >= min && ((x.rate ?? 1) < 0.6 || x.recentMisses >= 3)).sort((a, b) => (a.rate ?? 0) - (b.rate ?? 0)).slice(0, 5);
export { addDays };
