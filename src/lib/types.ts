import type { DateFormat, YMD } from './dates.ts';
import type { HabitType, Recurrence, ScheduleVersion } from './schedule.ts';
export interface Profile { id: string; display_name: string; email: string | null; avatar_url: string | null; timezone: string; week_start: 0 | 1 | 6; date_format: DateFormat; time_format: '24h' | '12h'; theme: 'dark' | 'light'; role: 'user' | 'admin'; onboarded: boolean }
export interface Category { id: string; name: string; icon: string | null }
export interface Habit { id: string; category_id: string | null; name: string; description: string; icon: string | null; habit_type: HabitType; target_value: number | null; unit: string | null; increment: number; threshold: number; status: 'active' | 'paused' | 'archived'; created_at: string }
export type Schedule = ScheduleVersion;
export interface Completion { id: string; habit_id: string; local_date: YMD; status: 'completed' | 'partial'; numeric_value: number | null; duration_seconds: number | null; target_snapshot: number | null }
export interface NotifPrefs { enabled: boolean; preferences: { daily_time?: string | null; muted_habits?: string[] } }
export type { Recurrence, HabitType };
export type ActionResult<T = null> = { ok: true; data: T } | { ok: false; error: string };
