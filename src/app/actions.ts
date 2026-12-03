'use server';
// All writes go through these server actions: session check → rate limit → Zod validation → ownership
// check → write. Row Level Security and database constraints enforce the same rules a second time.
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { isValidYMD, todayIn } from '@/lib/dates.ts';
import { statusFromValue } from '@/lib/schedule.ts';
import { rateLimit } from '@/lib/ratelimit';
import { completionSchema, contentSchema, goalSchema, habitSchema, notifSchema, preferencesSchema, prayerPreferenceSchema, slideSchema, sunnahCategorySchema, sunnahEntrySchema, type CompletionInput, type HabitInput, type GoalInput } from '@/lib/schemas.ts';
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

    // Validate achievements only from stored server completion records.
    const completions = check(await sb.from('habit_completions').select('habit_id, local_date, status').eq('user_id', userId));
    const completedCount = (completions ?? []).filter((c: {status:string}) => c.status === 'completed').length;
    const unlock = async (key: string) => {
      check(await sb.from('user_achievements').upsert({ user_id: userId, achievement_key: key }, { onConflict: 'user_id,achievement_key', ignoreDuplicates: true }));
    };
    if (completedCount >= 1) await unlock('first-step');
    if (completedCount >= 100) await unlock('consistent');
    const byHabit = new Map<string, Set<string>>();
    for (const c of completions ?? []) if (c.status === 'completed') {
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

const onboardingSchema = z.object({ display_name: z.string().trim().max(60).optional(), timezone: z.string().optional(), week_start: z.union([z.literal(0), z.literal(1), z.literal(6)]).optional(), theme: z.enum(['dark', 'light']).optional(), habit: z.any().optional() });
export async function completeOnboarding(raw: unknown) {
  return guard(async (c) => {
    const v = onboardingSchema.parse(raw);
    const prayer = await c.sb.from('prayer_preferences').select('latitude,longitude').eq('user_id', c.userId).maybeSingle();
    check(prayer);
    if (prayer.data?.latitude == null || prayer.data.longitude == null) return fail('Choose a prayer location before finishing setup.');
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
      username: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,30}$/),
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
  }, 60);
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
  }, 60);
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
  return guard(async ({ sb, userId, role }) => {
    if (role !== 'admin') return fail('Not authorised');
    const v = sunnahEntrySchema.parse(raw);
    const slugSource = typeof v.slug === 'string' ? v.slug : v.title;
    const slug = slugSource.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 180);
    if (!slug) return fail('Enter a title that can form a URL slug.');
    const category = check(await sb.from('sunnah_categories').select('name').eq('id', v.category_id).single());
    const row = {
      category: category.name, category_id: v.category_id, title: v.title, slug,
      short_description: v.short_description, detailed_explanation: v.detailed_explanation,
      practice_guidance: v.practice_guidance, arabic: v.arabic, english: v.english,
      source_book: v.source_book, hadith_number: v.hadith_number, reference: v.reference, source_url: v.source_url,
      grading: v.grading, scholarly_notes: v.scholarly_notes, status: v.status,
      published: v.status === 'published', created_by: userId,
    };
    if (v.id) check(await sb.from('sunnah_entries').update(row).eq('id', v.id).select('id').single());
    else check(await sb.from('sunnah_entries').insert(row).select('id').single());
    revalidatePath('/sunnah');
    revalidatePath('/admin/sunnah');
    return null;
  }, 30);
}

export async function saveSunnahCategory(raw: unknown) {
  return guard(async ({ sb, role }) => {
    if (role !== 'admin') return fail('Not authorised');
    const v=sunnahCategorySchema.parse(raw);
    const slug=v.name.toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,120);
    if(!slug)return fail('Category name must include a letter or number.');
    check(await sb.from('sunnah_categories').insert({name:v.name,slug,description:v.description,position:999,published:true}).select('id').single());
    revalidatePath('/sunnah');revalidatePath('/admin/sunnah');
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
    revalidatePath('/sunnah');
    return null;
  }, 120);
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
