import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import webpush from 'web-push';
import { fetchPrayerTimes, type PrayerName, type PrayerTimes } from '@/lib/prayer-times';
import { todayIn, minutesNowIn, type YMD } from '@/lib/dates.ts';
import { createAdminClient } from '@/lib/supabase/admin';
import { builtInAdhan } from '@/lib/adhan-audio';
import { prayerReminderDueAt } from '@/lib/notification-schedule';

type ScheduleRow = {
  habit_id: string;
  effective_from: YMD;
  recurrence_type: 'daily' | 'weekdays' | 'weekly_target' | 'custom';
  selected_days: number[];
  interval_days: number | null;
  start_date: YMD;
  end_date: YMD | null;
  reminder_time: string | null;
  active: boolean;
};

function isQuiet(mins: number, prefs: Record<string, unknown>) {
  if (typeof prefs.quiet_start !== 'string' || typeof prefs.quiet_end !== 'string') return false;
  const [sh, sm] = prefs.quiet_start.split(':').map(Number);
  const [eh, em] = prefs.quiet_end.split(':').map(Number);
  const start = sh * 60 + sm, end = eh * 60 + em;
  return start <= end ? mins >= start && mins <= end : mins >= start || mins <= end;
}

function isScheduled(schedule: ScheduleRow | undefined, date: YMD) {
  if (!schedule || !schedule.active || date < schedule.start_date || (schedule.end_date && date > schedule.end_date)) return false;
  if (schedule.recurrence_type === 'weekdays') {
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    return (schedule.selected_days ?? []).includes(weekday);
  }
  if (schedule.recurrence_type === 'custom') {
    const interval = schedule.interval_days ?? 1;
    return interval > 0 && (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${schedule.start_date}T00:00:00Z`)) / 86400000 % interval === 0;
  }
  return true;
}

function dueAt(time: string | null | undefined, now: number) {
  if (!time || !/^([01]\d|2[0-3]):[0-5]\d/.test(time)) return false;
  const [hour, minute] = time.slice(0, 5).split(':').map(Number);
  const due = hour * 60 + minute;
  return now >= due && now - due <= 10;
}

function samePrayerSettings(cache: Record<string, unknown> | null, prayer: Record<string, unknown>, date: YMD) {
  return Boolean(cache &&
    cache.local_date === date &&
    Number(cache.latitude) === Number(prayer.latitude) &&
    Number(cache.longitude) === Number(prayer.longitude) &&
    cache.timezone === prayer.timezone &&
    cache.calculation_method === prayer.calculation_method &&
    cache.asr_method === prayer.asr_method);
}

async function loadPrayerTimes(
  sb: ReturnType<typeof createAdminClient>,
  userId: string,
  date: YMD,
  timezone: string,
  prayer: Record<string, any>,
) {
  const { data: cached, error } = await sb.from('prayer_time_cache').select('*').eq('user_id', userId).eq('local_date', date).maybeSingle();
  if (error) throw error;
  if (samePrayerSettings(cached, { ...prayer, timezone }, date)) return cached.timings as PrayerTimes;
  const result = await fetchPrayerTimes(
    Number(prayer.latitude),
    Number(prayer.longitude),
    timezone,
    prayer.calculation_method,
    prayer.asr_method,
    date,
  );
  const timings = result.times;
  const { error: saveError } = await sb.from('prayer_time_cache').upsert({
    user_id: userId,
    local_date: date,
    latitude: prayer.latitude,
    longitude: prayer.longitude,
    timezone,
    calculation_method: prayer.calculation_method,
    asr_method: prayer.asr_method,
    timings,
  }, { onConflict: 'user_id,local_date' });
  if (saveError) throw saveError;
  return timings;
}

export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey || !process.env.VAPID_SUBJECT) return NextResponse.json({ error: 'Push is not configured' }, { status: 503 });
  webpush.setVapidDetails(process.env.VAPID_SUBJECT, publicKey, privateKey);

  const sb = createAdminClient();
  const { data: prefs, error: prefsError } = await sb.from('notification_preferences').select('user_id,enabled,preferences').eq('enabled', true);
  if (prefsError) return NextResponse.json({ error: 'Could not load notification preferences' }, { status: 500 });

  let sent = 0, failed = 0, expired = 0;
  for (const pref of prefs ?? []) {
    const preferences = (pref.preferences ?? {}) as Record<string, any>;
    const [profileResult, prayerResult, habitsResult, subsResult, prayerSettingsResult, adhanPreferencesResult] = await Promise.all([
      sb.from('profiles').select('timezone').eq('id', pref.user_id).maybeSingle(),
      sb.from('prayer_preferences').select('latitude,longitude,location_name,timezone,calculation_method,asr_method,prayer_notifications').eq('user_id', pref.user_id).maybeSingle(),
      sb.from('habits').select('id,name,status,prayer_key').eq('user_id', pref.user_id).eq('status', 'active'),
      sb.from('push_subscriptions').select('id,endpoint,p256dh,auth').eq('user_id', pref.user_id).eq('active', true),
      sb.from('salah_notification_settings').select('prayer_key,notifications_enabled,reminder_minutes,adhan_enabled,adhan_source,adhan_url').eq('user_id', pref.user_id),
      sb.from('adhan_audio_preferences').select('default_source').eq('user_id', pref.user_id).maybeSingle(),
    ]);
    if (profileResult.error || prayerResult.error || habitsResult.error || subsResult.error || prayerSettingsResult.error || adhanPreferencesResult.error) {
      console.error('[notifications] Could not load one or more user notification records', profileResult.error || prayerResult.error || habitsResult.error || subsResult.error || prayerSettingsResult.error || adhanPreferencesResult.error);
      failed++;
      continue;
    }
    const profileTimezone = profileResult.data?.timezone;
    if (!profileTimezone) {
      console.error('[notifications] A user profile has no timezone; reminders were skipped.');
      failed++;
      continue;
    }
    const prayerPrefs = prayerResult.data;
    const prayerTimezone = prayerPrefs?.timezone || profileTimezone;
    let profileDate: YMD, prayerDate: YMD, profileMinutes: number, prayerMinutes: number;
    try {
      profileDate = todayIn(profileTimezone);
      prayerDate = todayIn(prayerTimezone);
      profileMinutes = minutesNowIn(profileTimezone);
      prayerMinutes = minutesNowIn(prayerTimezone);
    } catch (cause) {
      console.error('[notifications] A user timezone is invalid; reminders were skipped.', cause);
      failed++;
      continue;
    }
    if (isQuiet(profileMinutes, preferences)) continue;

    const [{ data: schedules, error: schedulesError }, { data: completions, error: completionsError }] = await Promise.all([
      sb.from('habit_schedules').select('habit_id,effective_from,recurrence_type,selected_days,interval_days,start_date,end_date,reminder_time,active')
        .eq('user_id', pref.user_id).lte('effective_from', profileDate).order('effective_from', { ascending: false }),
      sb.from('habit_completions').select('habit_id').eq('user_id', pref.user_id).eq('local_date', profileDate),
    ]);
    if (schedulesError || completionsError) {
      console.error('[notifications] Could not load habit schedules or completions', schedulesError || completionsError);
      failed++;
      continue;
    }

    const latestSchedule = new Map<string, ScheduleRow>();
    for (const row of schedules ?? []) if (!latestSchedule.has(row.habit_id)) latestSchedule.set(row.habit_id, row as ScheduleRow);
    const completed = new Set((completions ?? []).map((row: { habit_id: string }) => row.habit_id));
    const mutedHabits = new Set<string>(preferences.muted_habits ?? []);
    const mutedPrayers = new Set<string>(preferences.muted_prayers ?? []);
    const subscriptions = subsResult.data ?? [];
    const send = async (subscription: (typeof subscriptions)[number], key: string, title: string, body: string, extra: Record<string, unknown> = {}) => {
      const { error: claimError } = await sb.from('notification_deliveries').insert({
        user_id: pref.user_id,
        subscription_id: subscription.id,
        notification_key: key,
      });
      if (claimError?.code === '23505') return;
      if (claimError) {
        console.error('[notifications] Could not claim a delivery key', claimError);
        failed++;
        return;
      }
      try {
        await webpush.sendNotification(
          { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
          JSON.stringify({ title, body, tag: key, url: '/home', ...extra }),
        );
        sent++;
      } catch (cause) {
        const statusCode = (cause as { statusCode?: number }).statusCode;
        if (statusCode === 404 || statusCode === 410) {
          const { error: updateError } = await sb.from('push_subscriptions').update({ active: false }).eq('id', subscription.id);
          if (updateError) { console.error('[notifications] Could not deactivate an expired subscription', updateError); failed++; }
          else expired++;
        } else {
          console.error('[notifications] Web Push delivery failed', cause);
          failed++;
          const { error: deleteError } = await sb.from('notification_deliveries').delete().eq('subscription_id', subscription.id).eq('notification_key', key);
          if (deleteError) { console.error('[notifications] Could not release a failed delivery claim', deleteError); failed++; }
        }
      }
    };

    let prayerTimes: PrayerTimes | null = null;
    if (prayerPrefs && prayerPrefs.latitude != null && prayerPrefs.longitude != null) {
      try {
        prayerTimes = await loadPrayerTimes(sb, pref.user_id, prayerDate, prayerTimezone, prayerPrefs);
      } catch (cause) {
        console.error('[notifications] Could not calculate/cache the prayer schedule', cause);
        failed++;
      }
      if (prayerTimes) {
        const prayerSettings = new Map((prayerSettingsResult.data ?? []).map((row) => [row.prayer_key, row]));
        const defaultAdhanSource = adhanPreferencesResult.data?.default_source ?? 'adhan-aqib-azeez';
        for (const prayerName of ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as PrayerName[]) {
          const settings = prayerSettings.get(prayerName);
          const notificationsEnabled = settings?.notifications_enabled ?? prayerPrefs.prayer_notifications;
          const reminderMinutes = Number(settings?.reminder_minutes ?? 0);
          if (!notificationsEnabled || mutedPrayers.has(prayerName) || !prayerReminderDueAt(prayerTimes[prayerName], reminderMinutes, prayerMinutes)) continue;
          let adhanUrl: string | null = null;
          let adhanSource: string | null = null;
          const adhanEnabled = settings?.adhan_enabled ?? true;
          if (adhanEnabled) {
            const resolvedSource = settings?.adhan_source && settings.adhan_source !== 'default' ? settings.adhan_source : defaultAdhanSource;
            adhanSource = resolvedSource;
            const builtIn = builtInAdhan(resolvedSource);
            if (builtIn) adhanUrl = builtIn.src;
          }
          for (const subscription of subscriptions) {
            await send(subscription, `${prayerDate}:prayer:${prayerName}`, `${prayerName} Salah`, `It is time for ${prayerName} prayer in ${prayerTimezone}.`, {
              prayer: prayerName,
              adhanEnabled,
              adhanSource,
              adhanUrl,
              userId: pref.user_id,
            });
          }
        }
      }
    }

    let openHabits = 0;
    for (const habit of habitsResult.data ?? []) {
      const schedule = latestSchedule.get(habit.id);
      if (!isScheduled(schedule, profileDate)) continue;
      const isComplete = completed.has(habit.id);
      if (!isComplete) openHabits++;
      if (isComplete || mutedHabits.has(habit.id) || !dueAt(schedule?.reminder_time, profileMinutes)) continue;
      for (const subscription of subscriptions) {
        await send(subscription, `${profileDate}:habit:${habit.id}`, 'MOMIN habit reminder', habit.name);
      }
    }

    if (openHabits > 0 && dueAt(preferences.daily_time, profileMinutes)) {
      for (const subscription of subscriptions) {
        await send(subscription, `${profileDate}:daily`, 'MOMIN daily reminder', `You have ${openHabits} habits still open today.`);
      }
    }
  }
  return NextResponse.json({ sent, failed, expiredSubscriptions: expired });
}
