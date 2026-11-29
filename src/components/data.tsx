'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createClient } from '@/lib/supabase/client';
import { setCompletion } from '@/app/actions';
import { addDays, formatDate, formatTime, todayIn, type YMD } from '@/lib/dates.ts';
import { aggregateDays, overallStreaks, sortVersions, statusFromValue, versionFor, type CompletionLite, type DayAgg, type DayCell, type ScheduleVersion } from '@/lib/schedule.ts';
import type { CompletionInput } from '@/lib/schemas.ts';
import type { Category, Completion, Habit, NotifPrefs, Profile } from '@/lib/types';
import { useToast } from './ui';

interface AppData {
  profile: Profile; setProfile: (p: Profile) => void;
  categories: Category[]; habits: Habit[];
  versionsBy: Map<string, ScheduleVersion[]>;
  compsBy: Map<string, Map<YMD, Completion>>;
  notif: NotifPrefs; setNotif: (n: NotifPrefs) => void;
  loading: boolean; error: string | null;
  reload: (what?: 'all' | 'habits' | 'completions') => Promise<void>;
  today: YMD; now: Date;
  history: { days: DayAgg[]; byHabit: Map<string, DayCell[]>; from: YMD };
  overall: { current: number; longest: number };
  record: (i: CompletionInput) => Promise<boolean>;
  isBusy: (habitId: string, date: YMD) => boolean;
  fmtDate: (d: YMD) => string; fmtTime: (t: string) => string;
  latest: (habitId: string) => ScheduleVersion | null;
}
const Ctx = createContext<AppData | null>(null);
export const useApp = () => { const v = useContext(Ctx); if (!v) throw new Error('useApp outside provider'); return v; };

const PAGE = 1000;
async function fetchCompletions(): Promise<Completion[]> {
  const sb = createClient();
  const out: Completion[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await sb.from('habit_completions').select('id, habit_id, local_date, status, numeric_value, duration_seconds, target_snapshot').order('local_date').order('id').range(from, from + PAGE - 1);
    if (error) throw error;
    out.push(...(data ?? []).map((r: any) => ({ ...r, numeric_value: r.numeric_value == null ? null : Number(r.numeric_value), target_snapshot: r.target_snapshot == null ? null : Number(r.target_snapshot) })));
    if (!data || data.length < PAGE) break;
  }
  return out;
}
async function fetchStructure() {
  const sb = createClient();
  const [c, h, s] = await Promise.all([
    sb.from('categories').select('id, name, icon').order('name'),
    sb.from('habits').select('id, category_id, name, description, icon, habit_type, target_value, unit, increment, threshold, status, created_at').order('created_at'),
    sb.from('habit_schedules').select('habit_id, effective_from, recurrence_type, selected_days, weekly_target, interval_days, start_date, end_date, reminder_time, active'),
  ]);
  for (const r of [c, h, s]) if (r.error) throw r.error;
  return {
    categories: (c.data ?? []) as Category[],
    habits: (h.data ?? []).map((x: any) => ({ ...x, target_value: x.target_value == null ? null : Number(x.target_value), increment: Number(x.increment) })) as Habit[],
    schedules: (s.data ?? []).map((x: any) => ({ ...x, selected_days: x.selected_days ?? [], reminder_time: x.reminder_time ? String(x.reminder_time).slice(0, 5) : null })) as ScheduleVersion[],
  };
}

export function AppDataProvider({ initialProfile, children }: { initialProfile: Profile; children: ReactNode }) {
  const toast = useToast();
  const [profile, setProfile] = useState(initialProfile);
  const [categories, setCategories] = useState<Category[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [schedules, setSchedules] = useState<ScheduleVersion[]>([]);
  const [comps, setComps] = useState<Completion[]>([]);
  const [notif, setNotif] = useState<NotifPrefs>({ enabled: false, preferences: {} });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const busyRef = useRef(new Set<string>());
  const compsRef = useRef(comps);
  compsRef.current = comps;

  const reload = useCallback(async (what: 'all' | 'habits' | 'completions' = 'all') => {
    try {
      const jobs: Promise<void>[] = [];
      if (what !== 'completions') jobs.push(fetchStructure().then((r) => { setCategories(r.categories); setHabits(r.habits); setSchedules(r.schedules); }));
      if (what !== 'habits') jobs.push(fetchCompletions().then(setComps));
      if (what === 'all') jobs.push((async () => {
        const { data } = await createClient().from('notification_preferences').select('enabled, preferences').maybeSingle();
        if (data) setNotif({ enabled: data.enabled, preferences: data.preferences ?? {} });
      })());
      await Promise.all(jobs);
      setError(null);
    } catch (e) {
      console.error(e);
      setError('We could not load your data. Check your connection and try again.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { reload('all'); }, [reload]);
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(t); }, []);
  useEffect(() => { // pick up changes made on another device when the tab regains focus
    const f = () => { if (document.visibilityState === 'visible') reload('completions'); };
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, [reload]);
  useEffect(() => { document.documentElement.dataset.theme = profile.theme; try { localStorage.setItem('momin-theme', profile.theme); } catch { /* ignore */ } }, [profile.theme]);

  const today = useMemo(() => todayIn(profile.timezone, now), [profile.timezone, now]);
  const versionsBy = useMemo(() => { const m = new Map<string, ScheduleVersion[]>(); for (const s of schedules) m.set(s.habit_id, [...(m.get(s.habit_id) ?? []), s]); m.forEach((v, k) => m.set(k, sortVersions(v))); return m; }, [schedules]);
  const compsBy = useMemo(() => { const m = new Map<string, Map<YMD, Completion>>(); for (const c of comps) { const inner = m.get(c.habit_id) ?? new Map(); inner.set(c.local_date, c); m.set(c.habit_id, inner); } return m; }, [comps]);

  const history = useMemo(() => {
    let from: YMD = today;
    versionsBy.forEach((vs) => vs.forEach((v) => { if (v.start_date < from) from = v.start_date; }));
    comps.forEach((c) => { if (c.local_date < from) from = c.local_date; });
    const floor = addDays(today, -1830);
    if (from < floor) from = floor;
    const agg = aggregateDays(habits, versionsBy, compsBy as Map<string, Map<YMD, CompletionLite>>, from, today, today, profile.week_start);
    return { days: agg.days, byHabit: agg.byHabit, from };
  }, [habits, versionsBy, compsBy, comps, today, profile.week_start]);
  const overall = useMemo(() => overallStreaks(history.days, today), [history, today]);

  const record = useCallback(async (input: CompletionInput) => {
    const key = `${input.habit_id}:${input.date}`;
    if (busyRef.current.has(key)) return false;
    busyRef.current.add(key); setBusy(new Set(busyRef.current));
    const snapshot = compsRef.current;
    const h = habits.find((x) => x.id === input.habit_id);
    if (h) { // optimistic update, mirrors the server's derivation
      let nv = input.numeric_value, ds = input.duration_seconds;
      if (input.done === true) { if (h.habit_type === 'numeric' && nv == null) nv = h.target_value; if (h.habit_type === 'duration' && ds == null) ds = Math.round((h.target_value ?? 0) * 60); }
      if (input.done === false) { nv = 0; ds = 0; }
      const status = statusFromValue(h, { numeric_value: nv, duration_seconds: ds, done: input.done });
      setComps((l) => { const rest = l.filter((c) => !(c.habit_id === h.id && c.local_date === input.date)); return status ? [...rest, { id: `tmp-${key}`, habit_id: h.id, local_date: input.date, status, numeric_value: h.habit_type === 'numeric' ? nv ?? null : null, duration_seconds: h.habit_type === 'duration' ? ds ?? null : null, target_snapshot: h.target_value }] : rest; });
    }
    try {
      const r = await setCompletion(input);
      if (!r.ok) { setComps(snapshot); toast('error', r.error); return false; }
      setComps((l) => { const rest = l.filter((c) => !(c.habit_id === input.habit_id && c.local_date === input.date)); return r.data ? [...rest, r.data] : rest; });
      return true;
    } catch {
      setComps(snapshot); toast('error', 'Could not save. Check your connection and try again.'); return false;
    } finally { busyRef.current.delete(key); setBusy(new Set(busyRef.current)); }
  }, [habits, toast]);

  const latest = useCallback((id: string) => { const vs = versionsBy.get(id) ?? []; return versionFor(vs, today) ?? vs[vs.length - 1] ?? null; }, [versionsBy, today]);
  const value: AppData = { profile, setProfile, categories, habits, versionsBy, compsBy, notif, setNotif, loading, error, reload, today, now, history, overall, record, isBusy: (h, d) => busy.has(`${h}:${d}`), fmtDate: (d) => formatDate(d, profile.date_format), fmtTime: (t) => formatTime(t, profile.time_format === '12h'), latest };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
