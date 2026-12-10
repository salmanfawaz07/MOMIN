import { z } from 'zod';
import { isValidTimezone, isValidYMD } from './dates.ts';
import { ageFromDateOfBirth, validDateOfBirth } from './age.ts';
import { ISLAMIC_MONTHS } from './islamic-months.ts';
import { THEME_IDS } from './themes.ts';

const ymd = z.string().refine(isValidYMD, 'Invalid date');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');
export const themeSchema = z.enum(THEME_IDS);

export const habitSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, 'Name is required').max(80),
  description: z.string().trim().default(''),
  category_id: z.string().uuid().nullable().default(null),
  new_category: z.string().trim().max(40).default(''),
  icon: z.string().max(40).nullable().default(null),
  prayer_key: z.enum(['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']).nullable().default(null),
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
  theme: themeSchema,
});
export type PreferencesInput = z.infer<typeof preferencesSchema>;

export const notifSchema = z.object({
  enabled: z.boolean(),
  preferences: z.object({
    daily_time: time.nullable().optional(),
    muted_habits: z.array(z.string().uuid()).max(500).optional(),
    muted_prayers: z.array(z.enum(['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'])).max(5).optional(),
    quiet_start: time.nullable().optional(),
    quiet_end: time.nullable().optional(),
  }),
});

export const slideSchema = z.object({ position: z.number().int().min(1).max(4), label: z.string().max(80), heading: z.string().max(200), description: z.string().max(2000), background_image_url: z.string().max(500).refine((s) => s === '' || /^https:\/\//.test(s), 'Must be an https:// URL') });
export const contentSchema = z.object({ key: z.enum(['terms', 'privacy']), title: z.string().max(200), body: z.string().max(100000) });
export const communityUsernameSchema = z.string().trim().toLowerCase()
  .min(3, 'Username must be at least 3 characters')
  .max(30, 'Username must be 30 characters or fewer')
  .regex(/^[a-z0-9_]+$/, 'Use lowercase letters, numbers, and underscores only');

export const goalSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(1, 'Title is required').max(120),
  description: z.string().trim().max(2000).default(''),
  duration: z.enum(['weekly', 'monthly', 'yearly']),
  target_value: z.coerce.number().positive('Target must be greater than 0').max(1_000_000),
  unit: z.string().trim().max(30).default(''),
  start_date: ymd,
  deadline: ymd,
  status: z.enum(['active', 'paused', 'completed', 'archived']).default('active'),
  current_value: z.coerce.number().min(0).max(1_000_000).default(0),
  linked_habit_id: z.string().uuid().nullable().default(null),
}).refine((v) => v.deadline >= v.start_date, { path: ['deadline'], message: 'Deadline must be after the start date' });
export type GoalInput = z.infer<typeof goalSchema>;

export const prayerPreferenceSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  location_name: z.string().trim().max(120).nullable().optional(),
  timezone: z.string().refine(isValidTimezone, 'Unknown timezone').optional(),
  calculation_method: z.enum(['MWL','ISNA','Egypt','Makkah','Karachi','Tehran','Jafari']),
  asr_method: z.enum(['standard','hanafi']),
  prayer_notifications: z.boolean(),
});

export const sunnahEntrySchema = z.object({
  id: z.string().uuid().optional(),
  category_id: z.string().uuid(),
  title: z.string().trim().min(1).max(160),
  slug: z.string().trim().max(180).optional(),
  short_description: z.string().trim().min(1).max(500),
  detailed_explanation: z.string().trim().min(1).max(10000),
  practice_guidance: z.string().trim().min(1).max(5000),
  arabic: z.string().max(10000).default(''),
  english: z.string().max(10000).default(''),
  source_book: z.string().trim().min(1).max(120),
  hadith_number: z.string().trim().min(1).max(80),
  reference: z.string().trim().min(1).max(200),
  source_url: z.union([
    z.literal(''),
    z.string().max(500).url().refine(value => value.startsWith('https://'), 'Source must use HTTPS'),
  ]),
  grading: z.string().trim().max(120).default(''),
  scholarly_notes: z.string().max(5000).default(''),
  source_type: z.enum(['quran', 'hadith', 'scholarly_explanation', 'other']).default('other'),
  chapter: z.string().trim().max(240).default(''),
  narrator: z.string().trim().max(240).default(''),
  arabic_source_reference: z.string().trim().max(500).default(''),
  english_source_reference: z.string().trim().max(500).default(''),
  grading_authority: z.string().trim().max(200).default(''),
  verification_notes: z.string().trim().max(2000).default(''),
  tags: z.string().trim().max(1000).default(''),
  benefits: z.string().trim().max(5000).default(''),
  practical_application: z.string().trim().max(5000).default(''),
  when_to_practice: z.string().trim().max(1000).default(''),
  reward_text: z.string().trim().max(5000).default(''),
  reward_reference: z.string().trim().max(500).default(''),
  status: z.enum(['draft','review','approved','rejected','published','unpublished','archived']),
});
export const sunnahCategorySchema = z.object({
  name:z.string().trim().min(1).max(100),
  description:z.string().trim().max(500).default(''),
});

const monthSourceUrlSchema = z.union([
  z.literal(''),
  z.string().max(500).url().refine((value) => value.startsWith('https://'), 'Source must use HTTPS'),
]).default('');

const monthVerseDraftSchema = z.object({
  text: z.string().trim().max(5000).default(''),
  reference: z.string().trim().max(200).default(''),
  source_url: monthSourceUrlSchema,
});

const monthVerseSchema = z.object({
  text: z.string().trim().min(1).max(5000),
  reference: z.string().trim().min(1).max(200),
  source_url: monthSourceUrlSchema,
});

const monthHadithDraftSchema = z.object({
  text: z.string().trim().max(5000).default(''),
  source: z.string().trim().max(200).default(''),
  reference: z.string().trim().max(200).default(''),
  grading: z.enum(['', 'sahih', 'hasan']).default(''),
  grading_authority: z.string().trim().max(200).default(''),
  source_url: monthSourceUrlSchema,
});

const monthHadithSchema = z.object({
  text: z.string().trim().min(1).max(5000),
  source: z.string().trim().min(1).max(200),
  reference: z.string().trim().min(1).max(200),
  grading: z.enum(['sahih', 'hasan']),
  grading_authority: z.string().trim().min(1).max(200),
  source_url: monthSourceUrlSchema,
});

export const islamicMonthContentSchema = z.object({
  month_number: z.number().int().min(1).max(12),
  month_name: z.string().trim().min(1).max(80),
  introduction: z.string().trim().max(3000).default(''),
  significance: z.string().trim().max(5000).default(''),
  focus: z.string().trim().max(5000).default(''),
  recommended_practices: z.string().trim().max(8000).default(''),
  quran_verses: z.array(monthVerseDraftSchema).max(20).default([]),
  hadiths: z.array(monthHadithDraftSchema).max(20).default([]),
  reminders: z.string().trim().max(5000).default(''),
  preparation_guidance: z.string().trim().max(5000).default(''),
});

export const publishIslamicMonthContentSchema = islamicMonthContentSchema.extend({
  introduction: z.string().trim().min(1, 'Add a short introduction before publishing.').max(3000),
  significance: z.string().trim().min(1, 'Add the month significance before publishing.').max(5000),
  quran_verses: z.array(monthVerseSchema).max(20),
  hadiths: z.array(monthHadithSchema).max(20),
});

export const hijriMonthSchema = z.number().int().min(1).max(ISLAMIC_MONTHS.length);

export const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email address');
export const passwordSchema = z.string().min(8, 'At least 8 characters').max(72, 'At most 72 characters');
export const registerSchema = z.object({
  date_of_birth: z.string().refine((value) => validDateOfBirth(value), 'Enter a valid date of birth that is not in the future'),
  display_name: z.string().trim().max(60).optional(),
  email: emailSchema.optional(),
  password: passwordSchema.optional(),
  confirm: z.string().optional(),
  terms: z.boolean().optional(),
  privacy: z.boolean().optional(),
  guardian_name: z.string().trim().max(160).optional(),
  guardian_email: emailSchema.optional(),
  relationship: z.enum(['parent', 'legal_guardian']).optional(),
}).superRefine((value, ctx) => {
  const age = ageFromDateOfBirth(value.date_of_birth);
  if (age === null) return;
  const add = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
  if (age >= 18) {
    if (!value.display_name?.trim()) add('display_name', 'Required');
    if (!value.email) add('email', 'Enter a valid email address');
    if (!value.password) add('password', 'Enter a valid password');
    if (value.password !== value.confirm) add('confirm', 'Passwords do not match');
    if (value.terms !== true) add('terms', 'You must accept the terms to continue');
    if (value.privacy !== true) add('privacy', 'You must acknowledge the privacy notice to continue');
  } else {
    if (!value.guardian_name?.trim() || value.guardian_name.trim().length < 2) add('guardian_name', 'Enter the parent or legal guardian full name');
    if (!value.guardian_email) add('guardian_email', 'Enter a valid parent or legal guardian email');
    if (!value.relationship) add('relationship', 'Choose Parent or Legal Guardian');
  }
});
export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1, 'Required') });
export const resetSchema = z.object({ password: passwordSchema, confirm: z.string() }).refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });
