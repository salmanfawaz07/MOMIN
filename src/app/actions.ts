'use server';
// All writes go through these server actions: session check → rate limit → Zod validation → ownership
// check → write. Row Level Security and database constraints enforce the same rules a second time.
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { todayIn } from '@/lib/dates.ts';
import { statusFromValue } from '@/lib/schedule.ts';
import { rateLimit } from '@/lib/ratelimit';
import { completionSchema, contentSchema, habitSchema, notifSchema, preferencesSchema, slideSchema, type CompletionInput, type HabitInput } from '@/lib/schemas.ts';
import type { ActionResult, Completion } from '@/lib/types';
import { z } from 'zod';

type Ctx = { sb: Awaited<ReturnType<typeof createClient>>; userId: string; tz: string; role: string };
class UserError extends Error {}
const fail = (m: string): never => { throw new UserError(m); };

async function guard<T>(fn: (c: Ctx) => Promise<T>, limit = 120): Promise<ActionResult<T>> {
  try {
    const sb = await createClient();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return { ok: false, error: 'Your session has expired. Please sign in again.' };
    if (!rateLimit(`act:${user.id}`, limit, 60_000)) return { ok: false, error: 'Too many requests. Please wait a moment.' };
    const { data: p } = await sb.from('profiles').select('timezone, role').eq('id', user.id).maybeSingle();
    return { ok: true, data: await fn({ sb, userId: user.id, tz: p?.timezone ?? 'UTC', role: p?.role ?? 'user' }) };
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message };
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? 'Invalid input' };
    const dbError = e as { code?: string; constraint?: string; message?: string };
    console.error('[action]', e);
    if (dbError.code === '23514' && (dbError.constraint === 'habits_description_check' || dbError.message?.includes('habits_description_check'))) {
      return { ok: false, error: 'Run supabase/migrations/0005_habit_description_unlimited.sql in Supabase, then try saving the habit again.' };
    }
    return { ok: false, error: dbError.code === '23505' ? 'That already exists.' : 'Something went wrong. Please try again.' };
  }
}
// Untyped Supabase client: results are treated as `any` (DB constraints + RLS validate the real shape).
const check = (r: { data: any; error: unknown }): any => { if (r.error) throw r.error; return r.data; };

async function saveHabitImpl({ sb, userId, tz }: Ctx, raw: HabitInput) {
  const parsed = habitSchema.safeParse(raw);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const v = parsed.data;
  let categoryId = v.category_id;
  if (v.new_category) {
    const existing = check(await sb.from('categories').select('id').eq('user_id', userId).ilike('name', v.new_category.replace(/[%_]/g, '\\$&')).maybeSingle());
    categoryId = existing?.id ?? check(await sb.from('categories').insert({ user_id: userId, name: v.new_category }).select('id').single()).id;
  }
  const isNumeric = v.habit_type !== 'checkbox';
  const row = { category_id: categoryId, name: v.name, description: v.description, icon: v.icon, habit_type: v.habit_type, target_value: isNumeric ? v.target_value : null, unit: v.habit_type === 'duration' ? 'min' : isNumeric ? v.unit || null : null, increment: v.increment, threshold: isNumeric ? v.threshold : 100 };
  const base = { user_id: userId, recurrence_type: v.recurrence_type, selected_days: v.recurrence_type === 'weekdays' ? [...v.selected_days].sort() : [], weekly_target: v.recurrence_type === 'weekly_target' ? v.weekly_target : null, interval_days: v.recurrence_type === 'custom' ? v.interval_days : null, start_date: v.start_date, end_date: v.end_date, reminder_time: v.reminder_time };
  if (!v.id) {
    const { id } = check(await sb.from('habits').insert({ ...row, user_id: userId, status: v.active ? 'active' : 'paused' }).select('id').single());
    check(await sb.from('habit_schedules').insert({ ...base, habit_id: id, effective_from: v.start_date, active: v.active }).select('id').single());
    return { id: id as string };
  }
  const cur = check(await sb.from('habits').select('id, status').eq('id', v.id).eq('user_id', userId).maybeSingle());
  if (!cur) return fail('Habit not found');
  check(await sb.from('habits').update(row).eq('id', v.id).eq('user_id', userId).select('id').single());
  const versions = check(await sb.from('habit_schedules').select('effective_from').eq('habit_id', v.id).order('effective_from', { ascending: true }));
  const first = versions?.[0]?.effective_from as string | undefined;
  if (first && v.start_date < first) check(await sb.from('habit_schedules').update({ effective_from: v.start_date }).eq('habit_id', v.id).eq('effective_from', first).select('id').single());
  // A schedule change applies from today onward; earlier dates keep the schedule that applied then.
  const status = cur.status === 'archived' ? 'archived' : v.active ? 'active' : 'paused';
  if (status !== cur.status) check(await sb.from('habits').update({ status }).eq('id', v.id).eq('user_id', userId).select('id').single());
  check(await sb.from('habit_schedules').upsert({ ...base, habit_id: v.id, effective_from: todayIn(tz), active: status === 'active' }, { onConflict: 'habit_id,effective_from' }).select('id'));
  return { id: v.id };
}

export async function saveHabit(raw: HabitInput) {
  const r = await guard((c) => saveHabitImpl(c, raw), 60);
  if (r.ok) revalidatePath('/habits');
  return r;
}

export async function setHabitStatus(id: string, status: 'active' | 'paused' | 'archived') {
  return guard(async ({ sb, userId, tz }) => {
    z.string().uuid().parse(id); z.enum(['active', 'paused', 'archived']).parse(status);
    check(await sb.from('habits').update({ status }).eq('id', id).eq('user_id', userId).select('id').single());
    const latest = check(await sb.from('habit_schedules').select('*').eq('habit_id', id).order('effective_from', { ascending: false }).limit(1).single());
    const { id: _i, created_at: _c, ...copy } = latest;
    check(await sb.from('habit_schedules').upsert({ ...copy, effective_from: todayIn(tz), active: status === 'active' }, { onConflict: 'habit_id,effective_from' }).select('id'));
    return null;
  }, 60);
}

export async function deleteHabit(id: string) {
  return guard(async ({ sb, userId }) => {
    z.string().uuid().parse(id);
    check(await sb.from('habits').delete().eq('id', id).eq('user_id', userId).select('id').single());
    return null;
  }, 30);
}

/** Record, update or clear (value 0 / done=false) a completion. Returns the stored row, or null when cleared. */
export async function setCompletion(raw: CompletionInput): Promise<ActionResult<Completion | null>> {
  return guard(async ({ sb, userId, tz }) => {
    const i = completionSchema.parse(raw);
    if (i.date > todayIn(tz)) return fail('Future dates cannot be recorded.');
    if (i.date < '2000-01-01') return fail('Date is out of range.');
    const h = check(await sb.from('habits').select('id, habit_type, target_value, threshold').eq('id', i.habit_id).eq('user_id', userId).maybeSingle());
    if (!h) return fail('Habit not found');
    const first = check(await sb.from('habit_schedules').select('start_date').eq('habit_id', h.id).order('start_date', { ascending: true }).limit(1).maybeSingle());
    if (first && i.date < first.start_date) return fail('That date is before the habit started.');
    let { numeric_value, duration_seconds } = i;
    if (i.done === true) {
      if (h.habit_type === 'numeric' && numeric_value == null) numeric_value = Number(h.target_value);
      if (h.habit_type === 'duration' && duration_seconds == null) duration_seconds = Math.round(Number(h.target_value) * 60);
    }
    if (i.done === false) { numeric_value = 0; duration_seconds = 0; }
    const status = statusFromValue({ habit_type: h.habit_type, target_value: h.target_value == null ? null : Number(h.target_value), threshold: h.threshold }, { numeric_value, duration_seconds, done: i.done });
    if (!status) {
      check(await sb.from('habit_completions').delete().eq('user_id', userId).eq('habit_id', h.id).eq('local_date', i.date).select('id'));
      return null;
    }
    const row = check(await sb.from('habit_completions').upsert({ user_id: userId, habit_id: h.id, local_date: i.date, status, numeric_value: h.habit_type === 'numeric' ? numeric_value : null, duration_seconds: h.habit_type === 'duration' ? duration_seconds : null, target_snapshot: h.target_value, completed_at: new Date().toISOString() }, { onConflict: 'user_id,habit_id,local_date' }).select('id, habit_id, local_date, status, numeric_value, duration_seconds, target_snapshot').single());
    return { ...row, numeric_value: row.numeric_value == null ? null : Number(row.numeric_value), target_snapshot: row.target_snapshot == null ? null : Number(row.target_snapshot) } as Completion;
  }, 240);
}

export async function updatePreferences(raw: unknown) {
  return guard(async ({ sb, userId }) => {
    const v = preferencesSchema.parse(raw);
    check(await sb.from('profiles').update(v).eq('id', userId).select('id').single());
    revalidatePath('/', 'layout');
    return null;
  }, 30);
}

export async function setAvatar(url: string | null) {
  return guard(async ({ sb, userId }) => {
    if (url !== null && !url.includes(`/storage/v1/object/public/avatars/${userId}/`)) return fail('Invalid avatar location');
    check(await sb.from('profiles').update({ avatar_url: url }).eq('id', userId).select('id').single());
    return null;
  }, 20);
}

const onboardingSchema = z.object({ display_name: z.string().trim().max(60).optional(), timezone: z.string().optional(), week_start: z.union([z.literal(0), z.literal(1), z.literal(6)]).optional(), theme: z.enum(['dark', 'light']).optional(), habit: z.any().optional() });
export async function completeOnboarding(raw: unknown) {
  return guard(async (c) => {
    const v = onboardingSchema.parse(raw);
    const patch: Record<string, unknown> = { onboarded: true };
    if (v.display_name) patch.display_name = v.display_name;
    if (v.timezone) { const p = preferencesSchema.shape.timezone.safeParse(v.timezone); if (!p.success) return fail('Unknown timezone'); patch.timezone = v.timezone; }
    if (v.week_start !== undefined) patch.week_start = v.week_start;
    if (v.theme) patch.theme = v.theme;
    check(await c.sb.from('profiles').update(patch).eq('id', c.userId).select('id').single());
    if (v.habit) await saveHabitImpl({ ...c, tz: (patch.timezone as string) ?? c.tz }, v.habit);
    revalidatePath('/', 'layout');
    return null;
  }, 20);
}

export async function saveNotificationPrefs(raw: unknown) {
  return guard(async ({ sb, userId }) => {
    const v = notifSchema.parse(raw);
    check(await sb.from('notification_preferences').upsert({ user_id: userId, enabled: v.enabled, preferences: v.preferences }, { onConflict: 'user_id' }).select('id').single());
    return null;
  }, 30);
}

// Admin-only content editing (role is read from the database, never from the client; RLS also enforces it).
export async function saveSlide(raw: unknown) {
  return guard(async ({ sb, role }) => {
    if (role !== 'admin') return fail('Not authorised');
    const { position, ...rest } = slideSchema.parse(raw);
    check(await sb.from('landing_slides').update(rest).eq('position', position).select('position').single());
    revalidatePath('/');
    return null;
  }, 30);
}
export async function saveContent(raw: unknown) {
  return guard(async ({ sb, role }) => {
    if (role !== 'admin') return fail('Not authorised');
    const { key, ...rest } = contentSchema.parse(raw);
    check(await sb.from('site_content').update(rest).eq('key', key).select('key').single());
    revalidatePath(`/${key}`);
    return null;
  }, 30);
}
