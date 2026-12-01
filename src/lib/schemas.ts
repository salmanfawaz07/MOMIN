import { z } from 'zod';
import { isValidTimezone, isValidYMD } from './dates.ts';

const ymd = z.string().refine(isValidYMD, 'Invalid date');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');

export const habitSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, 'Name is required').max(80),
  description: z.string().trim().max(1000).default(''),
  category_id: z.string().uuid().nullable().default(null),
  new_category: z.string().trim().max(40).default(''),
  icon: z.string().max(40).nullable().default(null),
  habit_type: z.enum(['checkbox', 'numeric', 'duration']),
  target_value: z.coerce.number().positive('Must be greater than 0').max(1_000_000).nullable().default(null),
  unit: z.string().trim().max(20).nullable().default(null),
  increment: z.coerce.number().positive().max(1_000_000).default(1),
  threshold: z.coerce.number().int().min(1).max(100).default(100),
  recurrence_type: z.enum(['daily', 'weekdays', 'weekly_target', 'custom']),
  selected_days: z.array(z.number().int().min(0).max(6)).default([]),
  weekly_target: z.coerce.number().int().min(1).max(7).nullable().default(null),
  interval_days: z.coerce.number().int().min(2).max(365).nullable().default(null),
  start_date: ymd,
  end_date: ymd.nullable().default(null),
  reminder_time: time.nullable().default(null),
  active: z.boolean().default(true),
}).superRefine((v, ctx) => {
  const bad = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
  if (v.habit_type !== 'checkbox' && !v.target_value) bad('target_value', 'A target is required');
  if (v.recurrence_type === 'weekdays' && v.selected_days.length === 0) bad('selected_days', 'Select at least one day');
  if (v.recurrence_type === 'weekly_target' && !v.weekly_target) bad('weekly_target', 'Choose a weekly target');
  if (v.recurrence_type === 'custom' && !v.interval_days) bad('interval_days', 'Enter an interval of 2 or more days');
  if (v.end_date && v.end_date < v.start_date) bad('end_date', 'End date must be after the start date');
});
export type HabitInput = z.input<typeof habitSchema>;
export type HabitData = z.output<typeof habitSchema>;

export const completionSchema = z.object({
  habit_id: z.string().uuid(),
  date: ymd,
  done: z.boolean().optional(),
  numeric_value: z.number().min(0).max(1_000_000).nullable().optional(),
  duration_seconds: z.number().int().min(0).max(86400).nullable().optional(),
});
export type CompletionInput = z.infer<typeof completionSchema>;

export const preferencesSchema = z.object({
  display_name: z.string().trim().min(1, 'Display name is required').max(60),
  timezone: z.string().refine(isValidTimezone, 'Unknown timezone'),
  week_start: z.union([z.literal(0), z.literal(1), z.literal(6)]),
  date_format: z.enum(['DMY', 'MDY', 'YMD']),
  time_format: z.enum(['24h', '12h']),
  theme: z.enum(['dark', 'light']),
});
export type PreferencesInput = z.infer<typeof preferencesSchema>;

export const notifSchema = z.object({
  enabled: z.boolean(),
  preferences: z.object({ daily_time: time.nullable().optional(), muted_habits: z.array(z.string().uuid()).max(500).optional() }),
});

export const slideSchema = z.object({ position: z.number().int().min(1).max(4), label: z.string().max(80), heading: z.string().max(200), description: z.string().max(2000), background_image_url: z.string().max(500).refine((s) => s === '' || /^https:\/\//.test(s), 'Must be an https:// URL') });
export const contentSchema = z.object({ key: z.enum(['terms', 'privacy']), title: z.string().max(200), body: z.string().max(100000) });

export const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email address');
export const passwordSchema = z.string().min(8, 'At least 8 characters').max(72, 'At most 72 characters');
export const registerSchema = z.object({ display_name: z.string().trim().min(1, 'Required').max(60), email: emailSchema, password: passwordSchema, confirm: z.string(), terms: z.boolean().refine((v) => v === true, 'You must accept the terms to continue') }).refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });
export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1, 'Required') });
export const resetSchema = z.object({ password: passwordSchema, confirm: z.string() }).refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });
