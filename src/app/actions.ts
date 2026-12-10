'use server';
// All writes go through these server actions: session check → rate limit → Zod validation → ownership
// check → write. Row Level Security and database constraints enforce the same rules a second time.
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { isValidYMD, todayIn } from '@/lib/dates.ts';
import { statusFromValue } from '@/lib/schedule.ts';
import { rateLimit } from '@/lib/ratelimit';
import { communityUsernameSchema, completionSchema, contentSchema, goalSchema, habitSchema, hijriMonthSchema, islamicMonthContentSchema, notifSchema, preferencesSchema, publishIslamicMonthContentSchema, prayerPreferenceSchema, slideSchema, sunnahCategorySchema, sunnahEntrySchema, themeSchema, type CompletionInput, type HabitInput, type GoalInput } from '@/lib/schemas.ts';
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
    const limitResult = await rateLimit(`act:${user.id}`, limit, 60_000);
    if (limitResult === 'limited') return { ok: false, error: 'Too many requests. Please wait a moment.' };
    if (limitResult === 'unavailable') return { ok: false, error: 'Saving is temporarily unavailable. Please try again shortly.' };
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
    if (dbError.code === '23505' && (dbError.constraint?.includes('community_profiles_username') || dbError.message?.includes('community_profiles_username'))) {
      return { ok: false, error: 'That username is already taken. Choose another one.' };
    }
    return { ok: false, error: dbError.code === '23505' ? 'That already exists.' : 'Something went wrong. Please try again.' };
  }
}
// Untyped Supabase client: results are treated as `any` (DB constraints + RLS validate the real shape).
const check = (r: { data: any; error: unknown }): any => { if (r.error) throw r.error; return r.data; };
async function requireAdminPermission(sb: Awaited<ReturnType<typeof createClient>>, permission: string) {
  const allowed = check(await sb.rpc('has_admin_permission', { p_permission: permission }));
  if (allowed !== true) fail('Not authorised');
}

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
  const row = { category_id: categoryId, name: v.name, description: v.description, icon: v.icon, prayer_key: v.prayer_key, habit_type: v.habit_type, target_value: isNumeric ? v.target_value : null, unit: v.habit_type === 'duration' ? 'min' : isNumeric ? v.unit || null : null, increment: v.increment, threshold: isNumeric ? v.threshold : 100 };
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

export async function importHabitTemplate(templateId: string, selectedNames?: string[]) {
  return guard(async ({ sb, userId, tz }) => {
    z.string().uuid().parse(templateId);
    const profile = check(await sb.from('profiles').select('onboarded').eq('id', userId).maybeSingle());
    if (!profile?.onboarded) return fail('Complete your profile and save a location before selecting habits.');
    const prayer = check(await sb.from('prayer_preferences').select('latitude,longitude').eq('user_id', userId).maybeSingle());
    if (prayer?.latitude == null || prayer?.longitude == null) return fail('Save a prayer location before selecting habit templates.');
    const template = check(await sb.from('habit_templates').select('id,key,name,habits').eq('id', templateId).eq('published', true).maybeSingle());
    if (!template) return fail('Template not found');
    const existing = check(await sb.from('habits').select('id,name,prayer_key').eq('user_id', userId));
    const existingNames = new Set((existing ?? []).map((h: { name: string }) => h.name.trim().toLowerCase()));
    const existingPrayers = new Set((existing ?? []).map((h: { prayer_key: string | null }) => h.prayer_key).filter(Boolean));
    const items = Array.isArray(template.habits) ? template.habits : [];
    let added = 0;
    for (const h of items as Array<{ name:string; description?:string; type?:'checkbox'|'numeric'|'duration'; target?:number; unit?:string; category?:string; icon?:string; prayer_key?:'Fajr'|'Dhuhr'|'Asr'|'Maghrib'|'Isha' }>) {
      if (h.prayer_key || /^(pray|prayer)\b/i.test(h.name) || /salah/i.test(h.name)) continue;
      const name = String(h.name ?? '').trim();
      if (selectedNames && !selectedNames.includes(name)) continue;
      if (!name || existingNames.has(name.toLowerCase())) continue;
      const r = await saveHabitImpl({ sb, userId, tz, role: 'user' }, {
        name,
        description: h.description ?? '',
        category_id: null,
        new_category: h.category ?? '',
        icon: h.icon ?? null,
        prayer_key: null,
        habit_type: h.type ?? 'checkbox',
        target_value: h.type === 'checkbox' ? null : h.target ?? null,
        unit: h.type === 'numeric' ? h.unit ?? null : h.type === 'duration' ? 'min' : null,
        increment: 1,
        threshold: 100,
        recurrence_type: 'daily',
        selected_days: [],
        weekly_target: null,
        interval_days: null,
        start_date: todayIn(tz),
        end_date: null,
        reminder_time: null,
        active: true,
      });
      existingNames.add(name.toLowerCase());
      added++;
    }
    revalidatePath('/habits');
    revalidatePath('/home');
    return { template: template.name, added };
  }, 60);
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
  return guard(async ({ sb, userId, tz }) => {
    z.string().uuid().parse(id);
    check(await sb.from('habits').update({ status: 'archived' }).eq('id', id).eq('user_id', userId).select('id').single());
    const latest = check(await sb.from('habit_schedules').select('*').eq('habit_id', id).order('effective_from', { ascending: false }).limit(1).maybeSingle());
    if (!latest) return null;
    const { id: _i, created_at: _c, ...copy } = latest;
    check(await sb.from('habit_schedules').upsert({ ...copy, effective_from: todayIn(tz), active: false }, { onConflict: 'habit_id,effective_from' }).select('id'));
    return null;
  }, 30);
}

export async function deleteHabits(ids: string[]) {
  return guard(async ({ sb, userId, tz }) => {
    const parsed = z.array(z.string().uuid()).min(1).max(500).parse(ids);
    const { data: owned, error: ownedError } = await sb.from('habits').select('id').eq('user_id', userId).in('id', [...new Set(parsed)]);
    if (ownedError) throw ownedError;
    const ownedIds = (owned ?? []).map((row: { id: string }) => row.id);
    if (ownedIds.length === 0) return { deleted: 0 };
    check(await sb.from('habits').update({ status: 'archived' }).eq('user_id', userId).in('id', ownedIds).select('id'));
    for (const habitId of ownedIds) {
      const latest = check(await sb.from('habit_schedules').select('*').eq('habit_id', habitId).order('effective_from', { ascending: false }).limit(1).maybeSingle());
      if (!latest) continue;
      const { id: _i, created_at: _c, ...copy } = latest;
      check(await sb.from('habit_schedules').upsert({ ...copy, effective_from: todayIn(tz), active: false }, { onConflict: 'habit_id,effective_from' }).select('id'));
    }
    revalidatePath('/habits');
    revalidatePath('/home');
    return { deleted: ownedIds.length };
  }, 120);
}

/** Record, update or clear (value 0 / done=false) a completion. Returns the stored row, or null when cleared. */
export async function setCompletion(raw: CompletionInput): Promise<ActionResult<Completion | null>> {
  return guard(async ({ sb, userId, tz }) => {
    const i = completionSchema.parse(raw);
    if (i.date > todayIn(tz)) return fail('Future dates cannot be recorded.');
    if (i.date < '2000-01-01') return fail('Date is out of range.');
    const h = check(await sb.from('habits').select('id, habit_type, target_value, threshold, prayer_key').eq('id', i.habit_id).eq('user_id', userId).maybeSingle());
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

    // Validate achievements only from stored server completion records.
    const completions = check(await sb.from('habit_completions').select('habit_id, local_date, status').eq('user_id', userId));
    const prayerHabits = check(await sb.from('habits').select('id,prayer_key').eq('user_id', userId).not('prayer_key','is',null));
    const prayerHabitIds = new Set((prayerHabits ?? []).map((p: {id:string}) => p.id));
    const completedPrayerRecords = (completions ?? []).filter((c: {habit_id:string;status:string}) => c.status === 'completed' && prayerHabitIds.has(c.habit_id));
    const { data: achievementDefinitions, error: achievementDefinitionsError } = await sb.from('achievements').select('key');
    if (achievementDefinitionsError) console.error('[completion achievements]', achievementDefinitionsError);
    const availableAchievementKeys = new Set((achievementDefinitions ?? []).map((achievement: { key: string }) => achievement.key));
    const unlock = async (key: string) => {
      if (!availableAchievementKeys.has(key)) return;
      check(await sb.from('user_achievements').upsert({ user_id: userId, achievement_key: key }, { onConflict: 'user_id,achievement_key', ignoreDuplicates: true }));
    };
    if (h.prayer_key || completedPrayerRecords.length >= 1) await unlock('first-salah');
    const prayerByDate = new Map<string,Set<string>>();
    for (const c of completedPrayerRecords as Array<{habit_id:string;local_date:string}>) {
      const dates = prayerByDate.get(c.local_date) ?? new Set<string>();
      dates.add(c.habit_id);
      prayerByDate.set(c.local_date,dates);
    }
    if ([...prayerByDate.values()].some((ids)=>ids.size>=5)) await unlock('five-prayers');
    const habitCompletedCount = (completions ?? []).filter((c: {habit_id:string;status:string}) => c.status === 'completed' && !prayerHabitIds.has(c.habit_id)).length;
    if (habitCompletedCount >= 10) await unlock('habit-builder');
    if (habitCompletedCount >= 30) await unlock('habit-master');
    const completeSalahDates=[...prayerByDate.entries()].filter(([,ids])=>ids.size>=5).map(([date])=>date).sort();
    let salahRun=0, previousSalah='';
    for (const date of completeSalahDates) {
      if (previousSalah) {
        const a=new Date(`${previousSalah}T00:00:00Z`);
        const b=new Date(`${date}T00:00:00Z`);
        salahRun=(b.getTime()-a.getTime())===86_400_000?salahRun+1:1;
      } else salahRun=1;
      previousSalah=date;
    }
    if (salahRun>=3) await unlock('salah-3-day');
    if (salahRun>=7) await unlock('salah-7-day');
    if (salahRun>=30) await unlock('salah-30-day');
    if (salahRun>=100) await unlock('salah-100-day');
    if (habitCompletedCount >= 1) await unlock('first-step');
    if (habitCompletedCount >= 100) await unlock('consistent');
    const byHabit = new Map<string, Set<string>>();
    for (const c of completions ?? []) if (c.status === 'completed' && !prayerHabitIds.has(c.habit_id)) {
      const dates = byHabit.get(c.habit_id) ?? new Set<string>(); dates.add(c.local_date); byHabit.set(c.habit_id, dates);
    }
    let longest = 0;
    for (const dates of byHabit.values()) {
      const sorted = [...dates].sort();
      let run = 0, previous = '';
      for (const date of sorted) {
        if (previous) {
          const a = new Date(`${previous}T00:00:00Z`);
          const b = new Date(`${date}T00:00:00Z`);
          run = (b.getTime() - a.getTime()) === 86_400_000 ? run + 1 : 1;
        } else run = 1;
        longest = Math.max(longest, run); previous = date;
      }
    }
    if (longest >= 3) await unlock('getting-started');
    if (longest >= 7) await unlock('one-week');
    if (longest >= 14) await unlock('two-weeks');
    if (longest >= 30) await unlock('monthly-discipline');
    if (longest >= 100) await unlock('century-club');

    // Keep linked goal progress derived from real completions in its active date range.
    const goals = check(await sb.from('goals').select('id, linked_habit_id, start_date, deadline, target_value, status').eq('user_id', userId).eq('status', 'active').not('linked_habit_id', 'is', null));
    for (const goal of goals ?? []) {
      const count = (completions ?? []).filter((c: {habit_id:string; local_date:string; status:string}) =>
        c.habit_id === goal.linked_habit_id && c.status === 'completed' && c.local_date >= goal.start_date && c.local_date <= goal.deadline
      ).length;
      const status = count >= Number(goal.target_value) ? 'completed' : 'active';
      await sb.from('goals').update({
        current_value: count,
        status,
        completed_at: status === 'completed' ? new Date().toISOString() : null,
      }).eq('id', goal.id).eq('user_id', userId);
      if (status === 'completed') await unlock('goal-achiever');
    }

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

const onboardingSchema = z.object({
  display_name: z.string().trim().max(60).optional(),
  timezone: z.string().optional(),
  week_start: z.union([z.literal(0), z.literal(1), z.literal(6)]).optional(),
  theme: themeSchema.optional(),
  habit: z.any().optional(),
  community_profile: z.object({
    username: communityUsernameSchema,
    bio: z.string().trim().max(500),
  }),
});
export async function completeOnboarding(raw: unknown) {
  return guard(async (c) => {
    const v = onboardingSchema.parse(raw);
    const prayer = await c.sb.from('prayer_preferences').select('latitude,longitude').eq('user_id', c.userId).maybeSingle();
    check(prayer);
    if (prayer.data?.latitude == null || prayer.data.longitude == null) return fail('Choose a prayer location before finishing setup.');
    check(await c.sb.from('community_profiles').update({
      ...v.community_profile,
      visibility: 'public',
    }).eq('user_id', c.userId).select('user_id').single());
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

export async function saveGoal(raw: GoalInput) {
  return guard(async ({ sb, userId }) => {
    const v = goalSchema.parse(raw);
    const row = {
      user_id: userId, title: v.title, description: v.description, duration: v.duration,
      target_value: v.target_value, unit: v.unit, start_date: v.start_date, deadline: v.deadline,
      status: v.status, current_value: v.current_value,
      linked_habit_id: v.linked_habit_id,
      completed_at: v.status === 'completed' ? new Date().toISOString() : null,
    };
    if (v.id) check(await sb.from('goals').update(row).eq('id', v.id).eq('user_id', userId).select('id').single());
    else check(await sb.from('goals').insert(row).select('id').single());
    return null;
  }, 60);
}

export async function deleteGoal(id: string) {
  return guard(async ({ sb, userId }) => {
    z.string().uuid().parse(id);
    check(await sb.from('goals').delete().eq('id', id).eq('user_id', userId).select('id').single());
    return null;
  }, 30);
}

export async function savePrayerPreferences(raw: unknown) {
  return guard(async ({ sb, userId }) => {
    const v = prayerPreferenceSchema.parse(raw);
    check(await sb.from('prayer_preferences').upsert({ user_id: userId, ...v }, { onConflict: 'user_id' }).select('user_id').single());
    revalidatePath('/', 'layout');
    return null;
  }, 30);
}

export async function setSunnahBookmark(sunnahId: string, bookmarked: boolean, practicing = false) {
  return guard(async ({ sb, userId }) => {
    z.string().uuid().parse(sunnahId);
    if (!bookmarked) check(await sb.from('user_sunnah_bookmarks').delete().eq('user_id', userId).eq('sunnah_id', sunnahId).select('sunnah_id'));
    else check(await sb.from('user_sunnah_bookmarks').upsert({ user_id: userId, sunnah_id: sunnahId, practicing }, { onConflict: 'user_id,sunnah_id' }).select('sunnah_id').single());
    return null;
  }, 60);
}

export async function savePushSubscription(raw: unknown) {
  return guard(async ({ sb, userId }) => {
    const v = z.object({
      endpoint: z.string().url().max(2048),
      p256dh: z.string().min(1).max(512),
      auth: z.string().min(1).max(512),
      user_agent: z.string().max(500).optional(),
    }).parse(raw);
    check(await sb.from('push_subscriptions').upsert({
      user_id: userId, endpoint: v.endpoint, p256dh: v.p256dh, auth: v.auth,
      user_agent: v.user_agent ?? null, active: true,
    }, { onConflict: 'user_id,endpoint' }).select('id').single());
    return null;
  }, 20);
}

const communityImagePath = (path: string, userId: string) =>
  path.startsWith(`${userId}/`) && /^[0-9a-f-]{36}\/(posts|messages)\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/i.test(path);

export async function updateCommunityProfile(raw: unknown) {
  return guard(async ({ sb, userId }) => {
    const v = z.object({
      username: communityUsernameSchema,
      bio: z.string().trim().max(500),
      visibility: z.enum(['public','private']),
      show_posts: z.boolean(),
      show_achievements: z.boolean(),
    }).parse(raw);
    check(await sb.from('community_profiles').update(v).eq('user_id', userId).select('user_id').single());
    return null;
  }, 20);
}

export async function createCommunityPost(raw: unknown) {
  return guard(async ({ sb, userId }) => {
    const v = z.object({
      body: z.string().trim().max(3000),
      image_path: z.string().max(512).nullable().optional(),
      achievement_key: z.string().max(100).nullable().optional(),
    }).parse(raw);
    if (v.image_path && !communityImagePath(v.image_path, userId)) return fail('Invalid community image path.');
    if (!v.body && !v.image_path && !v.achievement_key) return fail('Write something or add a photo or achievement.');
    let row: { id: string };
    if (v.achievement_key) {
      const draft = check(await sb.from('community_posts').select('id,status')
        .eq('author_id', userId).eq('achievement_key', v.achievement_key).eq('post_type', 'achievement').maybeSingle());
      if (!draft || draft.status !== 'pending_approval') return fail('This achievement has already been shared or is not available.');
      row = check(await sb.from('community_posts').update({
        body: v.body,
        image_path: v.image_path ?? null,
        status: 'published',
      }).eq('id', draft.id).eq('status', 'pending_approval').select('id').single());
    } else {
      row = check(await sb.from('community_posts').insert({
        author_id: userId,
        body: v.body,
        image_path: v.image_path ?? null,
      }).select('id').single());
    }
    return { id: row.id as string };
  }, 20);
}

export async function editCommunityPost(postId: string, body: string) {
  return guard(async ({ sb, userId }) => {
    z.string().uuid().parse(postId);
    const text = z.string().trim().min(1).max(3000).parse(body);
    check(await sb.from('community_posts').update({ body: text }).eq('id', postId).eq('author_id', userId).eq('post_type', 'standard').select('id').single());
    return null;
  }, 30);
}

export async function deleteCommunityPost(postId: string) {
  return guard(async ({ sb, userId }) => {
    z.string().uuid().parse(postId);
    const post = check(await sb.from('community_posts').select('image_path').eq('id', postId).eq('author_id', userId).maybeSingle());
    if (!post) return fail('Post not found.');
    if (post.image_path) {
      const { error } = await sb.storage.from('community-media').remove([post.image_path]);
      if (error) throw error;
    }
    check(await sb.from('community_posts').delete().eq('id', postId).eq('author_id', userId).select('id').single());
    return null;
  }, 30);
}

export async function reviewAchievementPost(postId: string, approved: boolean) {
  return guard(async ({ sb, userId }) => {
    z.string().uuid().parse(postId);
    z.boolean().parse(approved);
    if (approved) {
      check(await sb.from('community_posts').update({ status: 'published' }).eq('id', postId).eq('author_id', userId).eq('status', 'pending_approval').select('id').single());
    } else {
      check(await sb.from('community_posts').delete().eq('id', postId).eq('author_id', userId).eq('status', 'pending_approval').select('id').single());
    }
    return null;
  }, 30);
}

export async function toggleCommunityLike(postId: string, liked: boolean) {
  return guard(async ({ sb, userId }) => {
    z.string().uuid().parse(postId);
    z.boolean().parse(liked);
    if (liked) check(await sb.from('community_likes').upsert({ post_id: postId, user_id: userId }, { onConflict: 'post_id,user_id', ignoreDuplicates: true }).select('post_id'));
    else check(await sb.from('community_likes').delete().eq('post_id', postId).eq('user_id', userId).select('post_id'));
    return null;
  }, 60);
}

export async function addCommunityComment(postId: string, body: string) {
  return guard(async ({ sb, userId }) => {
    z.string().uuid().parse(postId);
    const text = z.string().trim().min(1).max(2000).parse(body);
    check(await sb.from('community_comments').insert({ post_id: postId, author_id: userId, body: text }).select('id').single());
    return null;
  }, 30);
}

export async function editCommunityComment(commentId: string, body: string) {
  return guard(async ({ sb, userId }) => {
    z.string().uuid().parse(commentId);
    const text = z.string().trim().min(1).max(2000).parse(body);
    check(await sb.from('community_comments').update({ body: text })
      .eq('id', commentId).eq('author_id', userId).select('id').single());
    return null;
  }, 30);
}

export async function deleteCommunityComment(commentId: string) {
  return guard(async ({ sb, userId }) => {
    z.string().uuid().parse(commentId);
    check(await sb.from('community_comments').delete().eq('id', commentId).eq('author_id', userId).select('id').single());
    return null;
  }, 30);
}

export async function toggleCommunityFollow(targetUserId: string, following: boolean) {
  return guard(async ({ sb, userId }) => {
    z.string().uuid().parse(targetUserId);
    z.boolean().parse(following);
    if (targetUserId === userId) return fail('You cannot follow yourself.');
    if (following) check(await sb.from('community_follows').upsert({ follower_id: userId, followee_id: targetUserId }, { onConflict: 'follower_id,followee_id', ignoreDuplicates: true }).select('followee_id'));
    else check(await sb.from('community_follows').delete().eq('follower_id', userId).eq('followee_id', targetUserId).select('followee_id'));
    return null;
  }, 60);
}

export async function setCommunityBlock(targetUserId: string, blocked: boolean) {
  return guard(async ({ sb, userId }) => {
    z.string().uuid().parse(targetUserId);
    z.boolean().parse(blocked);
    if (targetUserId === userId) return fail('You cannot block yourself.');
    if (blocked) {
      check(await sb.from('community_blocks').upsert({ blocker_id: userId, blocked_id: targetUserId }, { onConflict: 'blocker_id,blocked_id', ignoreDuplicates: true }).select('blocked_id'));
      check(await sb.from('community_follows').delete().eq('follower_id', userId).eq('followee_id', targetUserId));
      check(await sb.from('community_follows').delete().eq('follower_id', targetUserId).eq('followee_id', userId));
    } else check(await sb.from('community_blocks').delete().eq('blocker_id', userId).eq('blocked_id', targetUserId).select('blocked_id'));
    return null;
  }, 30);
}

export async function reportCommunityItem(raw: unknown) {
  return guard(async ({ sb, userId }) => {
    const v = z.object({
      target_type: z.enum(['profile','post','comment','message']),
      target_id: z.string().uuid(),
      reason: z.string().trim().min(1).max(80),
      details: z.string().trim().max(1000).default(''),
    }).parse(raw);
    check(await sb.from('community_reports').insert({ ...v, reporter_id: userId }).select('id').single());
    return null;
  }, 10);
}

export async function startCommunityConversation(otherUserId: string) {
  return guard(async ({ sb }) => {
    z.string().uuid().parse(otherUserId);
    const id = check(await sb.rpc('start_community_conversation', { p_other_user: otherUserId }));
    return { id: id as string };
  }, 20);
}

export async function sendCommunityMessage(raw: unknown) {
  return guard(async ({ sb, userId }) => {
    const v = z.object({
      conversation_id: z.string().uuid(),
      body: z.string().trim().max(5000).default(''),
      image_path: z.string().max(512).nullable().optional(),
    }).parse(raw);
    if (v.image_path && !communityImagePath(v.image_path, userId)) return fail('Invalid message image path.');
    if (!v.body && !v.image_path) return fail('Write a message or attach an image.');
    const row = check(await sb.from('community_messages').insert({
      conversation_id: v.conversation_id,
      sender_id: userId,
      body: v.body,
      image_path: v.image_path ?? null,
    }).select('id').single());
    return { id: row.id as string };
  }, 30);
}

export async function markCommunityConversationRead(conversationId: string) {
  return guard(async ({ sb, userId }) => {
    z.string().uuid().parse(conversationId);
    check(await sb.from('community_messages').update({ read_at: new Date().toISOString() })
      .eq('conversation_id', conversationId).neq('sender_id', userId).is('read_at', null));
    return null;
  }, 120);
}

export async function saveSunnahEntry(raw: unknown) {
  return guard(async ({ sb }) => {
    await requireAdminPermission(sb, 'content.edit');
    const v = sunnahEntrySchema.parse(raw);
    const slugSource = v.slug?.trim() || v.title;
    const slug = slugSource.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 180);
    if (!slug) return fail('Enter a title that can form a URL slug.');
    const category = check(await sb.from('sunnah_categories').select('name').eq('id', v.category_id).single());
    const row = {
      category: category.name, category_id: v.category_id, title: v.title, slug,
      short_description: v.short_description, practice_guidance: v.practice_guidance,
      arabic: v.arabic, english: v.english,
      source_book: v.source_book, hadith_number: v.hadith_number, reference: v.reference, source_url: v.source_url || '',
      grading: v.grading, scholarly_notes: v.scholarly_notes,
      source_type: v.source_type,
      chapter: v.chapter,
      narrator: v.narrator,
      arabic_source_reference: v.arabic_source_reference,
      english_source_reference: v.english_source_reference,
      grading_authority: v.grading_authority,
      verification_notes: v.verification_notes,
      tags: [...new Set(v.tags.split(',').map((tag) => tag.trim()).filter(Boolean))],
      when_to_practice: v.when_to_practice,
      reward_text: v.reward_text,
      reward_reference: v.reward_reference,
    };
    const saved = v.id
      ? check(await sb.from('sunnah_entries').update(row).eq('id', v.id).select('id').single())
      : check(await sb.from('sunnah_entries').insert({
        ...row,
        detailed_explanation: '',
        benefits: '',
        practical_application: '',
      }).select('id').single());
    const sourceFields = {
      source_type: v.source_type,
      source_name: v.source_book,
      source_work: v.source_book,
      chapter: v.chapter,
      narrator: v.narrator,
      reference_text: v.reference,
      source_url: v.source_url || null,
      position: 0,
    };
    const { data: existingSource, error: sourceLookupError } = await sb.from('sunnah_source_references')
      .select('id').eq('sunnah_entry_id', saved.id).order('position').limit(1).maybeSingle();
    if (sourceLookupError) throw sourceLookupError;
    if (existingSource) check(await sb.from('sunnah_source_references').update(sourceFields).eq('id', existingSource.id));
    else check(await sb.from('sunnah_source_references').insert({ ...sourceFields, sunnah_entry_id: saved.id }));
    revalidatePath('/deen/sunnah');
    revalidatePath('/deen');
    revalidatePath('/sunnah');
    revalidatePath('/admin/sunnah');
    return null;
  }, 30);
}

export async function submitSunnahEntryForReview(id: string) {
  return guard(async ({ sb }) => {
    await requireAdminPermission(sb, 'content.edit');
    const entryId = z.string().uuid().parse(id);
    check(await sb.rpc('submit_sunnah_entry_for_review', { p_entry_id: entryId, p_change_summary: '' }));
    revalidatePath('/admin/sunnah');
    return null;
  }, 30);
}

export async function reviewSunnahEntry(id: string, decision: 'approved' | 'rejected', comments = '') {
  return guard(async ({ sb }) => {
    await requireAdminPermission(sb, 'content.review');
    const entryId = z.string().uuid().parse(id);
    const parsedDecision = z.enum(['approved', 'rejected']).parse(decision);
    check(await sb.rpc('review_sunnah_entry', {
      p_entry_id: entryId,
      p_decision: parsedDecision,
      p_comments: z.string().max(2000).parse(comments),
    }));
    revalidatePath('/admin/sunnah');
    return null;
  }, 30);
}

export async function publishSunnahEntry(id: string) {
  return guard(async ({ sb }) => {
    await requireAdminPermission(sb, 'content.publish');
    check(await sb.rpc('publish_sunnah_entry', { p_entry_id: z.string().uuid().parse(id) }));
    revalidatePath('/admin/sunnah');
    revalidatePath('/deen/sunnah');
    revalidatePath('/deen');
    return null;
  }, 30);
}

export async function unpublishSunnahEntry(id: string) {
  return guard(async ({ sb }) => {
    await requireAdminPermission(sb, 'content.publish');
    check(await sb.rpc('unpublish_sunnah_entry', { p_entry_id: z.string().uuid().parse(id) }));
    revalidatePath('/admin/sunnah');
    revalidatePath('/deen/sunnah');
    revalidatePath('/deen');
    return null;
  }, 30);
}

export async function softDeleteSunnahEntry(id: string) {
  return guard(async ({ sb }) => {
    await requireAdminPermission(sb, 'content.edit');
    check(await sb.rpc('soft_delete_sunnah_entry', { p_entry_id: z.string().uuid().parse(id) }));
    revalidatePath('/admin/sunnah');
    revalidatePath('/deen/sunnah');
    revalidatePath('/deen');
    return null;
  }, 30);
}

const deenEntrySchema = z.object({
  id: z.string().uuid().optional(),
  content_type: z.enum(['dhikr', 'dua']),
  category_id: z.string().uuid(),
  slug: z.string().trim().max(160).optional(),
  recommended_repetitions: z.number().int().min(1).max(10000).nullable(),
  counter_enabled: z.boolean(),
  timing: z.string().trim().max(1600).default(''),
  recommended_time: z.string().trim().max(500).default(''),
  virtue_description: z.string().trim().max(5000).default(''),
  virtue_reference: z.string().trim().max(500).default(''),
  locale: z.string().regex(/^[a-z]{2,3}(-[A-Z]{2})?$/).default('en'),
  title: z.string().trim().min(1).max(240),
  short_description: z.string().trim().max(500).default(''),
  arabic_text: z.string().trim().min(1).max(10000),
  transliteration: z.string().trim().max(10000).default(''),
  translation: z.string().trim().min(1).max(10000),
  explanation: z.string().trim().max(10000).default(''),
  context: z.string().trim().max(5000).default(''),
  usage_notes: z.string().trim().max(5000).default(''),
  source_type: z.enum(['quran', 'hadith', 'scholarly_work', 'other']),
  source_name: z.string().trim().min(1).max(200),
  source_work: z.string().trim().max(240).default(''),
  chapter: z.string().trim().max(240).default(''),
  narrator: z.string().trim().max(240).default(''),
  surah_name: z.string().trim().max(120).default(''),
  surah_number: z.number().int().min(1).max(114).nullable().default(null),
  ayah_number: z.number().int().positive().nullable().default(null),
  reference_text: z.string().trim().min(1).max(500),
  edition: z.string().trim().max(240).default(''),
  numbering_system: z.string().trim().max(160).default(''),
  translator: z.string().trim().max(200).default(''),
  author: z.string().trim().max(200).default(''),
  publication_details: z.string().trim().max(1000).default(''),
  verification_notes: z.string().trim().max(2000).default(''),
  source_url: z.string().trim().max(1000).url().refine((value) => value.startsWith('https://'), 'Source must use HTTPS').or(z.literal('')).default(''),
  grade: z.enum(['sahih', 'hasan', 'daif', 'mawdu', 'other']).nullable().default(null),
  scholar_name: z.string().trim().max(200).default(''),
  grading_opinion: z.string().trim().max(2000).default(''),
});

export async function saveDeenEntry(raw: unknown) {
  return guard(async ({ sb, userId }) => {
    await requireAdminPermission(sb, 'content.edit');
    const v = deenEntrySchema.parse(raw);
    if (v.content_type === 'dhikr' && v.counter_enabled && v.recommended_repetitions === null) {
      return fail('Set a sourced repetition count or turn off the counter.');
    }
    if (v.grade && !v.scholar_name.trim()) return fail('Enter the scholar or authority for the grading.');
    const category = check(await sb.from('deen_categories').select('id')
      .eq('id', v.category_id).eq('content_type', v.content_type).is('deleted_at', null).single());
    if (!category) return fail('Choose an active category for this content type.');
    const slugSource = v.slug?.trim() || v.title;
    const slug = slugSource.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 160);
    if (!slug) return fail('Enter a title that can form a URL slug.');

    const entryData = {
      content_type: v.content_type,
      category_id: category.id,
      slug,
      recommended_repetitions: v.recommended_repetitions,
      counter_enabled: v.counter_enabled,
      timing: v.timing,
      recommended_time: v.recommended_time,
      virtue_description: v.virtue_description,
      virtue_reference: v.virtue_reference,
    };
    const entry = v.id
      ? check(await sb.from('deen_entries').update(entryData).eq('id', v.id).select('id').single())
      : check(await sb.from('deen_entries').insert(entryData).select('id').single());
    const entryId = entry.id as string;
    const translationData = {
      entry_id: entryId,
      locale: v.locale,
      title: v.title,
      short_description: v.short_description,
      arabic_text: v.arabic_text,
      transliteration: v.transliteration,
      translation: v.translation,
      explanation: v.explanation,
      context: v.context,
      usage_notes: v.usage_notes,
    };
    check(await sb.from('deen_entry_translations').upsert(translationData, { onConflict: 'entry_id,locale' }));

    const sourceFields = {
      source_type: v.source_type,
      source_name: v.source_name,
      source_work: v.source_work,
      chapter: v.chapter,
      narrator: v.narrator,
      surah_name: v.surah_name,
      surah_number: v.surah_number,
      ayah_number: v.ayah_number,
      reference_text: v.reference_text,
      edition: v.edition,
      numbering_system: v.numbering_system,
      translator: v.translator,
      author: v.author,
      publication_details: v.publication_details,
      verification_notes: v.verification_notes,
      source_url: v.source_url || null,
      position: 0,
    };
    const { data: source, error: sourceLookupError } = await sb.from('deen_source_references')
      .select('id').eq('entry_id', entryId).order('position').limit(1).maybeSingle();
    if (sourceLookupError) throw sourceLookupError;
    const savedSource = source
      ? check(await sb.from('deen_source_references').update(sourceFields).eq('id', source.id).select('id').single())
      : check(await sb.from('deen_source_references').insert({ ...sourceFields, entry_id: entryId }).select('id').single());
    const { data: existingGrade, error: gradeLookupError } = await sb.from('deen_grading_opinions')
      .select('id').eq('entry_id', entryId).order('created_at').limit(1).maybeSingle();
    if (gradeLookupError) throw gradeLookupError;
    if (v.grade) {
      const gradeData = {
        entry_id: entryId,
        source_reference_id: savedSource.id,
        grade: v.grade,
        scholar_name: v.scholar_name,
        opinion: v.grading_opinion,
      };
      if (existingGrade) check(await sb.from('deen_grading_opinions').update(gradeData).eq('id', existingGrade.id));
      else check(await sb.from('deen_grading_opinions').insert(gradeData));
    } else if (existingGrade) {
      check(await sb.from('deen_grading_opinions').delete().eq('id', existingGrade.id));
    }

    revalidatePath('/deen');
    revalidatePath(`/deen/${v.content_type}`);
    revalidatePath('/admin');
    revalidatePath(`/admin/${v.content_type}`);
    return { id: entryId };
  }, 30);
}

export async function submitDeenEntryForReview(id: string) {
  return guard(async ({ sb }) => {
    await requireAdminPermission(sb, 'content.edit');
    const entryId = z.string().uuid().parse(id);
    check(await sb.rpc('submit_deen_entry_for_review', { p_entry_id: entryId, p_change_summary: '' }));
    revalidatePath('/admin/reviews');
    return null;
  }, 30);
}

export async function reviewDeenEntry(id: string, decision: 'approved' | 'rejected', comments = '') {
  return guard(async ({ sb }) => {
    await requireAdminPermission(sb, 'content.review');
    check(await sb.rpc('review_deen_entry', {
      p_entry_id: z.string().uuid().parse(id),
      p_decision: z.enum(['approved', 'rejected']).parse(decision),
      p_comments: z.string().max(2000).parse(comments),
    }));
    revalidatePath('/admin/reviews');
    revalidatePath('/admin/dhikr');
    revalidatePath('/admin/dua');
    return null;
  }, 30);
}

export async function publishDeenEntry(id: string) {
  return guard(async ({ sb }) => {
    await requireAdminPermission(sb, 'content.publish');
    check(await sb.rpc('publish_deen_entry', { p_entry_id: z.string().uuid().parse(id) }));
    revalidatePath('/admin/reviews');
    revalidatePath('/deen/dhikr');
    revalidatePath('/deen/dua');
    revalidatePath('/deen');
    return null;
  }, 30);
}

export async function unpublishDeenEntry(id: string) {
  return guard(async ({ sb }) => {
    await requireAdminPermission(sb, 'content.publish');
    check(await sb.rpc('unpublish_deen_entry', { p_entry_id: z.string().uuid().parse(id) }));
    revalidatePath('/admin/reviews');
    revalidatePath('/deen/dhikr');
    revalidatePath('/deen/dua');
    revalidatePath('/deen');
    return null;
  }, 30);
}

export async function softDeleteDeenEntry(id: string) {
  return guard(async ({ sb }) => {
    await requireAdminPermission(sb, 'content.edit');
    check(await sb.rpc('soft_delete_deen_entry', { p_entry_id: z.string().uuid().parse(id) }));
    revalidatePath('/admin/reviews');
    revalidatePath('/admin/dhikr');
    revalidatePath('/admin/dua');
    revalidatePath('/deen/dhikr');
    revalidatePath('/deen/dua');
    return null;
  }, 30);
}

export async function setDeenBookmark(entryId: string, bookmarked: boolean) {
  return guard(async ({ sb, userId }) => {
    const id = z.string().uuid().parse(entryId);
    if (bookmarked) {
      check(await sb.from('deen_entry_bookmarks').upsert({ user_id: userId, entry_id: id }, { onConflict: 'user_id,entry_id' }));
    } else {
      check(await sb.from('deen_entry_bookmarks').delete().eq('user_id', userId).eq('entry_id', id));
    }
    revalidatePath('/deen/dhikr');
    revalidatePath('/deen/dua');
    return null;
  }, 60);
}

type DhikrTasbihSessionRow = {
  id: string;
  entry_id: string;
  current_count: number;
  target_count: number | null;
  completed: boolean;
  session_date: string;
  completed_at: string | null;
};

const dhikrSessionFields = 'id,entry_id,current_count,target_count,completed,session_date,completed_at';

async function activeDhikrSession(sb: Awaited<ReturnType<typeof createClient>>, userId: string, entryId: string) {
  return check(await sb.from('dhikr_tasbih_sessions').select(dhikrSessionFields)
    .eq('user_id', userId).eq('entry_id', entryId).eq('completed', false)
    .order('created_at', { ascending: false }).limit(1).maybeSingle()) as DhikrTasbihSessionRow | null;
}

export async function beginDhikrSession(entryId: string, startFresh = false): Promise<ActionResult<DhikrTasbihSessionRow>> {
  return guard(async ({ sb, userId, tz }) => {
    const id = z.string().uuid().parse(entryId);
    const fresh = z.boolean().parse(startFresh);
    const entry = check(await sb.from('deen_entries').select('id,recommended_repetitions')
      .eq('id', id).eq('content_type', 'dhikr').maybeSingle());
    if (!entry) return fail('This Dhikr is no longer available.');

    const latest = check(await sb.from('dhikr_tasbih_sessions').select(dhikrSessionFields)
      .eq('user_id', userId).eq('entry_id', id)
      .order('created_at', { ascending: false }).limit(1).maybeSingle()) as DhikrTasbihSessionRow | null;
    if (latest && (!fresh || !latest.completed)) return latest;

    const inserted = await sb.from('dhikr_tasbih_sessions').insert({
      user_id: userId,
      entry_id: id,
      current_count: 0,
      target_count: entry.recommended_repetitions ?? null,
      session_date: todayIn(tz),
    }).select(dhikrSessionFields).single();
    if (inserted.error) {
      if (inserted.error.code === '23505') {
        const concurrentSession = await activeDhikrSession(sb, userId, id);
        if (concurrentSession) return concurrentSession;
      }
      throw inserted.error;
    }
    return inserted.data as DhikrTasbihSessionRow;
  }, 60);
}

export async function saveDhikrSessionCount(sessionId: string, count: number): Promise<ActionResult<DhikrTasbihSessionRow>> {
  return guard(async ({ sb, userId }) => {
    const id = z.string().uuid().parse(sessionId);
    const nextCount = z.number().int().min(0).max(2147483647).parse(count);
    const session = check(await sb.from('dhikr_tasbih_sessions')
      .select('target_count,completed_at').eq('id', id).eq('user_id', userId).maybeSingle());
    if (!session) return fail('This Dhikr session could not be found.');

    const completed = session.target_count !== null && nextCount >= session.target_count;
    const completedAt = completed ? session.completed_at ?? new Date().toISOString() : null;
    return check(await sb.from('dhikr_tasbih_sessions').update({
      current_count: nextCount,
      completed,
      completed_at: completedAt,
      updated_at: new Date().toISOString(),
    }).eq('id', id).eq('user_id', userId).select(dhikrSessionFields).single()) as DhikrTasbihSessionRow;
  }, 600);
}

export async function saveSunnahCategory(raw: unknown) {
  return guard(async ({ sb }) => {
    await requireAdminPermission(sb, 'content.edit');
    const v=sunnahCategorySchema.parse(raw);
    const slug=v.name.toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,120);
    if(!slug)return fail('Category name must include a letter or number.');
    check(await sb.from('sunnah_categories').insert({name:v.name,slug,description:v.description,position:999}).select('id').single());
    revalidatePath('/deen/sunnah');revalidatePath('/sunnah');revalidatePath('/admin/sunnah');
    return null;
  },30);
}

export async function recordSunnahView(sunnahId: string) {
  return guard(async ({ sb, userId }) => {
    z.string().uuid().parse(sunnahId);
    check(await sb.from('user_sunnah_views').upsert({ user_id: userId, sunnah_id: sunnahId, viewed_at: new Date().toISOString() }, { onConflict: 'user_id,sunnah_id' }).select('sunnah_id').single());
    return null;
  }, 60);
}

export async function setSunnahCompletion(sunnahId: string, date: string, completed: boolean) {
  return guard(async ({ sb, userId, tz }) => {
    z.string().uuid().parse(sunnahId);
    z.string().refine((v) => isValidYMD(v), 'Invalid date').parse(date);
    if (date > todayIn(tz)) return fail('Future dates cannot be recorded.');
    if (completed) {
      check(await sb.from('user_sunnah_completions').upsert(
        { user_id: userId, sunnah_id: sunnahId, local_date: date },
        { onConflict: 'user_id,sunnah_id,local_date' },
      ).select('sunnah_id').single());
    } else {
      check(await sb.from('user_sunnah_completions').delete()
        .eq('user_id', userId).eq('sunnah_id', sunnahId).eq('local_date', date).select('sunnah_id'));
    }
    revalidatePath('/deen/sunnah');
    revalidatePath('/sunnah');
    return null;
  }, 120);
}

// Admin-only content editing (role is read from the database, never from the client; RLS also enforces it).
export async function saveSlide(raw: unknown) {
  return guard(async ({ sb }) => {
    await requireAdminPermission(sb, 'system.manage');
    const { position, ...rest } = slideSchema.parse(raw);
    check(await sb.from('landing_slides').update(rest).eq('position', position).select('position').single());
    revalidatePath('/');
    return null;
  }, 30);
}
export async function saveContent(raw: unknown) {
  return guard(async ({ sb }) => {
    await requireAdminPermission(sb, 'system.manage');
    const { key, ...rest } = contentSchema.parse(raw);
    check(await sb.from('site_content').update(rest).eq('key', key).select('key').single());
    revalidatePath(`/${key}`);
    return null;
  }, 30);
}

export async function saveIslamicMonthContent(raw: unknown) {
  return guard(async ({ sb }) => {
    await requireAdminPermission(sb, 'content.edit');
    const value = islamicMonthContentSchema.parse(raw);
    const existing = check(await sb.from('islamic_month_content')
      .select('month_number')
      .eq('month_number', value.month_number)
      .maybeSingle());
    const draft = { ...value, publication_status: 'draft', published_at: null };
    if (existing) {
      check(await sb.from('islamic_month_content')
        .update(draft)
        .eq('month_number', value.month_number)
        .select('month_number')
        .single());
    } else {
      check(await sb.from('islamic_month_content')
        .insert(draft)
        .select('month_number')
        .single());
    }
    revalidatePath('/admin/islamic-months');
    revalidatePath('/calendar');
    return null;
  }, 30);
}

export async function publishIslamicMonthContent(monthNumber: number) {
  return guard(async ({ sb }) => {
    await requireAdminPermission(sb, 'content.publish');
    const month = hijriMonthSchema.parse(monthNumber);
    const current = check(await sb.from('islamic_month_content')
      .select('month_number,month_name,introduction,significance,focus,recommended_practices,quran_verses,hadiths,reminders,preparation_guidance')
      .eq('month_number', month)
      .maybeSingle());
    if (!current) return fail('Save the month content before publishing.');
    const parsed = publishIslamicMonthContentSchema.safeParse(current);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Complete the required month content before publishing.');
    check(await sb.from('islamic_month_content')
      .update({ publication_status: 'published', published_at: new Date().toISOString() })
      .eq('month_number', month)
      .select('month_number')
      .single());
    revalidatePath('/admin/islamic-months');
    revalidatePath('/calendar');
    return null;
  }, 30);
}

export async function unpublishIslamicMonthContent(monthNumber: number) {
  return guard(async ({ sb }) => {
    await requireAdminPermission(sb, 'content.publish');
    const month = hijriMonthSchema.parse(monthNumber);
    const result = await sb.from('islamic_month_content')
      .update({ publication_status: 'draft', published_at: null })
      .eq('month_number', month)
      .select('month_number')
      .maybeSingle();
    check(result);
    if (!result.data) return fail('Month content not found.');
    revalidatePath('/admin/islamic-months');
    revalidatePath('/calendar');
    return null;
  }, 30);
}

export async function deleteIslamicMonthContent(monthNumber: number) {
  return guard(async ({ sb }) => {
    await requireAdminPermission(sb, 'content.edit');
    const month = hijriMonthSchema.parse(monthNumber);
    const result = await sb.from('islamic_month_content')
      .delete()
      .eq('month_number', month)
      .select('month_number')
      .maybeSingle();
    check(result);
    if (!result.data) return fail('Month content not found.');
    revalidatePath('/admin/islamic-months');
    revalidatePath('/calendar');
    return null;
  }, 30);
}
