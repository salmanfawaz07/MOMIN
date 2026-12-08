'use client';
import { Capacitor } from '@capacitor/core';
import { Bell, CalendarDays, BarChart3, ListChecks, Home, MoonStar, Users } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Wordmark } from './brand';
import { useApp } from './data';
import { Popover } from './ui';
import { minutesNowIn, todayIn } from '@/lib/dates.ts';
import { prayerTimeFor } from '@/lib/prayer-times';
import { builtInAdhan } from '@/lib/adhan-audio';
import { habitDayStates } from '@/lib/schedule.ts';
import { cn, initials } from '@/lib/utils';
import { createClient } from '@/lib/supabase/client';

const NAV = [{ href: '/home', label: 'Home', Icon: Home }, { href: '/habits', label: 'Habits', Icon: ListChecks }, { href: '/deen', label: 'Deen', Icon: MoonStar }, { href: '/community', label: 'Community', Icon: Users }, { href: '/insights', label: 'Insights', Icon: BarChart3 }, { href: '/calendar', label: 'Calendar', Icon: CalendarDays }];
export function Avatar({ size = 32 }: { size?: number }) {
  const { profile } = useApp();
  return profile.avatar_url
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={profile.avatar_url} alt="" width={size} height={size} className="rounded-full object-cover" style={{ width: size, height: size }} />
    : <span aria-hidden className="flex items-center justify-center rounded-full border border-line/15 bg-elevated text-[11px] font-semibold text-fg" style={{ width: size, height: size }}>{initials(profile.display_name, profile.email ?? undefined)}</span>;
}

/** Reminders due today: scheduled habits that are still open and whose reminder time has passed or is upcoming. */
function useReminders() {
  const { habits, versionsBy, compsBy, today, now, profile, notif } = useApp();
  return useMemo(() => {
    const mins = minutesNowIn(profile.timezone, now);
    const muted = new Set(notif.preferences.muted_habits ?? []);
    const out: { id: string; name: string; time: string; due: boolean }[] = [];
    for (const h of habits) {
      if (h.status !== 'active' || muted.has(h.id)) continue;
      const vs = versionsBy.get(h.id) ?? [];
      const cell = habitDayStates(vs, compsBy.get(h.id) ?? new Map(), today, today, today, profile.week_start)[0];
      if (cell.state !== 'pending') continue;
      const t = [...vs].reverse().find((v) => v.effective_from <= today)?.reminder_time;
      if (!t) continue;
      const [hh, mm] = t.split(':').map(Number);
      out.push({ id: h.id, name: h.name, time: t, due: hh * 60 + mm <= mins });
    }
    return out.sort((a, b) => (a.time < b.time ? -1 : 1));
  }, [habits, versionsBy, compsBy, today, now, profile, notif]);
}

function ForegroundAdhan() {
  const { profile } = useApp();
  const audio = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const message = event.data as {
        type?: string;
        payload?: { tag?: string; prayer?: string; adhanEnabled?: boolean; adhanSource?: string | null; adhanUrl?: string | null; userId?: string };
      };
      const payload = message.payload;
      if (message.type !== 'MOMIN_PUSH_RECEIVED' || !payload?.tag || payload.userId !== profile.id) return;
      const storageKey = `momin-notifications-fired:${profile.id}`;
      try {
        const persisted = JSON.parse(localStorage.getItem(storageKey) || '[]') as string[];
        if (persisted.includes(payload.tag)) return;
        persisted.push(payload.tag);
        localStorage.setItem(storageKey, JSON.stringify(persisted.slice(-200)));
      } catch (error) {
        console.error('[notifications] Could not store a delivered notification key', error);
        return;
      }
      if (!payload.prayer || !payload.adhanEnabled) return;
      void (async () => {
        let url = payload.adhanUrl ?? null;
        if (!url && payload.adhanSource === 'user-upload') {
          const supabase = createClient();
          const { data, error } = await supabase.from('salah_notification_settings').select('adhan_url').eq('user_id', profile.id).eq('prayer_key', payload.prayer).maybeSingle();
          if (error) throw error;
          if (data?.adhan_url) {
            const signed = await supabase.storage.from('adhan-audio').createSignedUrl(data.adhan_url, 3600);
            if (signed.error) throw signed.error;
            url = signed.data.signedUrl;
          }
        }
        if (!url) return;
        if (audio.current) audio.current.pause();
        audio.current = new Audio(url);
        await audio.current.play();
      })().catch((error) => console.warn('[adhan] Browser did not allow foreground playback', error));
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', onMessage);
      audio.current?.pause();
      audio.current = null;
    };
  }, [profile.id]);

  return null;
}

/** Fires browser notifications only when the user has enabled them AND granted permission. Works while MOMIN is open. */
function ReminderNotifier() {
  const { notif, today, now, profile, habits, versionsBy, compsBy, prayerPreferences, prayerTimes, prayerTimezone } = useApp();
  const fired = useRef(new Set<string>());
  const pending = useRef(new Set<string>());
  const [prayerSettings, setPrayerSettings] = useState<Record<string, { notifications_enabled: boolean; reminder_minutes: number; adhan_enabled: boolean; adhan_source: string; adhan_url: string | null }>>({});
  const [defaultAdhan, setDefaultAdhan] = useState('adhan-aqib-azeez');
  const [prayerSettingsLoaded, setPrayerSettingsLoaded] = useState(false);
  const [hasServerPush, setHasServerPush] = useState(false);
  const [pushChecked, setPushChecked] = useState(false);

  useEffect(() => {
    let active = true;
    const load = () => {
      setPrayerSettingsLoaded(false);
      setPrayerSettings({});
      setDefaultAdhan('adhan-aqib-azeez');
      void Promise.all([
        createClient().from('salah_notification_settings').select('prayer_key,notifications_enabled,reminder_minutes,adhan_enabled,adhan_source,adhan_url').eq('user_id', profile.id),
        createClient().from('adhan_audio_preferences').select('default_source').eq('user_id', profile.id).maybeSingle(),
      ]).then(([settingsResult, preferenceResult]) => {
          if (!active) return;
          if (settingsResult.error || preferenceResult.error) console.error('[adhan] Could not load local prayer reminders', settingsResult.error || preferenceResult.error);
          else {
            setPrayerSettings(Object.fromEntries((settingsResult.data ?? []).map((row) => [row.prayer_key, row])));
            setDefaultAdhan(preferenceResult.data?.default_source ?? 'adhan-aqib-azeez');
          }
          setPrayerSettingsLoaded(true);
        }).catch((error) => {
          if (!active) return;
          console.error('[adhan] Could not load local prayer reminders', error);
          setPrayerSettingsLoaded(true);
        });
    };
    load();
    window.addEventListener('momin-prayer-settings-changed', load);
    return () => {
      active = false;
      window.removeEventListener('momin-prayer-settings-changed', load);
    };
  }, [profile.id]);

  useEffect(() => {
    let active = true;
    const check = async () => {
      try {
        if (!notif.enabled || !('serviceWorker' in navigator) || !('PushManager' in window)) {
          if (active) { setHasServerPush(false); setPushChecked(true); }
          return;
        }
        const registration = await navigator.serviceWorker.getRegistration();
        if (!registration || !('pushManager' in registration)) {
          if (active) { setHasServerPush(false); setPushChecked(true); }
          return;
        }
        const subscription = await registration.pushManager.getSubscription();
        if (!subscription) {
          if (active) { setHasServerPush(false); setPushChecked(true); }
          return;
        }
        const { data, error } = await createClient().from('push_subscriptions').select('id').eq('endpoint', subscription.endpoint).eq('active', true).maybeSingle();
        if (error) throw error;
        if (active) { setHasServerPush(!!data); setPushChecked(true); }
      } catch (error) {
        console.error('[notifications] Could not verify background push status', error);
        if (active) { setHasServerPush(false); setPushChecked(true); }
      }
    };
    const refresh = () => {
      setPushChecked(false);
      void check();
    };
    setPushChecked(false);
    void check();
    window.addEventListener('momin:push-subscription-changed', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      window.removeEventListener('momin:push-subscription-changed', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [profile.id, notif.enabled]);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) return;
    if (!pushChecked || hasServerPush) return;
    if (!notif.enabled || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const mins = minutesNowIn(profile.timezone, now);
    const storageKey = `momin-notifications-fired:${profile.id}`;
    let persisted: string[] = [];
    try { persisted = JSON.parse(localStorage.getItem(storageKey) || '[]'); } catch { /* unavailable storage */ }
    const fire = (key: string, body: string, adhanUrl?: string | null) => {
      if (fired.current.has(key) || pending.current.has(key) || persisted.includes(key)) return;
      pending.current.add(key);
      void (async () => {
        try {
          if ('serviceWorker' in navigator) {
            const registration = await navigator.serviceWorker.getRegistration();
            if (registration) await registration.showNotification('MOMIN', { body, tag: key });
            else new Notification('MOMIN', { body, tag: key });
          } else new Notification('MOMIN', { body, tag: key });
          fired.current.add(key);
          persisted.push(key);
          localStorage.setItem(storageKey, JSON.stringify(persisted.slice(-200)));
          if (adhanUrl) {
            const audio = new Audio(adhanUrl);
            void audio.play().catch((error) => console.warn('[adhan] Browser did not allow foreground playback', error));
          }
        } catch (error) { console.error('[notifications] Could not show a local reminder', error); }
        finally { pending.current.delete(key); }
      })();
    };
    const muted = new Set(notif.preferences.muted_habits ?? []);
    let open = 0;
    for (const h of habits) {
      if (h.status !== 'active') continue;
      const vs = versionsBy.get(h.id) ?? [];
      const cell = habitDayStates(vs, compsBy.get(h.id) ?? new Map(), today, today, today, profile.week_start)[0];
      if (cell.state !== 'pending') continue;
      open++;
      if (muted.has(h.id)) continue;
      const t = [...vs].reverse().find((v) => v.effective_from <= today)?.reminder_time;
      if (!t) continue;
      const [hh, mm] = t.split(':').map(Number);
      const due = hh * 60 + mm;
      if (mins >= due && mins - due <= 5) fire(`${today}:${h.id}`, h.name);
    }
    const dt = notif.preferences.daily_time;
    if (dt && open > 0) { const [hh, mm] = dt.split(':').map(Number); if (mins >= hh * 60 + mm && mins - (hh * 60 + mm) <= 5) fire(`${today}:daily`, String(open)); }
    if (prayerSettingsLoaded && prayerTimes) {
      void (async () => {
        try {
          const prayerDate = todayIn(prayerTimezone, now);
          const prayerMins = minutesNowIn(prayerTimezone, now);
          const mutedPrayers = new Set<string>(notif.preferences.muted_prayers ?? []);
          for (const prayer of ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']) {
            if (mutedPrayers.has(prayer)) continue;
            const setting = prayerSettings[prayer];
            if (!(setting?.notifications_enabled ?? prayerPreferences?.prayer_notifications ?? false)) continue;
            const time = prayerTimeFor(prayerTimes, prayer);
            if (!time) continue;
            const [hour, minute] = time.split(':').map(Number);
            const due = hour * 60 + minute - Number(setting?.reminder_minutes ?? 0);
            if (due < 0 || prayerMins < due || prayerMins - due > 2) continue;
            let adhanUrl: string | null = null;
            if (setting?.adhan_enabled ?? true) {
              const adhanSource = setting?.adhan_source === 'default' || !setting?.adhan_source ? defaultAdhan : setting.adhan_source;
              adhanUrl = builtInAdhan(adhanSource)?.src ?? null;
              if (!adhanUrl && adhanSource === 'user-upload' && setting.adhan_url) {
                const signed = await createClient().storage.from('adhan-audio').createSignedUrl(setting.adhan_url, 3600);
                if (signed.error) console.error('[adhan] Could not sign the local Adhan recording', signed.error);
                else adhanUrl = signed.data.signedUrl;
              }
            }
            fire(`${prayerDate}:prayer:${prayer}`, `${prayer} Salah`, adhanUrl);
          }
        } catch (error) {
          console.error('[notifications] Could not schedule a local prayer reminder', error);
        }
      })();
    }
  }, [notif, today, now, profile, habits, versionsBy, compsBy, prayerPreferences, prayerTimes, prayerTimezone, prayerSettings, defaultAdhan, prayerSettingsLoaded, hasServerPush, pushChecked]);
  return null;
}

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { profile, fmtTime } = useApp();
  const reminders = useReminders();
  const dueCount = reminders.filter((r) => r.due).length;

  return (
    <div className={cn('authenticated-shell', path === '/home' && 'home-page-shell')}>
      <ReminderNotifier />
      <ForegroundAdhan />
      <header className="safe-t sticky top-0 z-30 px-3 pt-4 sm:px-5">
        <div className="premium-shell mx-auto flex h-14 max-w-6xl items-center gap-3 rounded-2xl border border-line/15 px-3 shadow-[0_14px_35px_rgb(0_0_0_/_.2)] sm:gap-6 sm:px-6 md:h-16">
          <Wordmark href="/home" className="text-lg" />
          <nav aria-label="Main" className="hidden flex-1 items-center gap-1 md:flex">
            {NAV.map(({ href, label }) => (
              <Link key={href} href={href} aria-current={path === href || (href === '/deen' && path.startsWith('/deen/')) ? 'page' : undefined} className={cn('rounded-md border px-3.5 py-2 text-sm transition', path === href || (href === '/deen' && path.startsWith('/deen/')) ? 'border-accent/20 bg-accent-strong/10 text-accent-strong' : 'border-transparent text-muted hover:bg-elevated/40 hover:text-fg')}>{label}</Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1 md:ml-0">
            <Popover label="Notifications" trigger={({ toggle, ref, open }) => (
              <button ref={ref} onClick={toggle} aria-haspopup="menu" aria-expanded={open} aria-label={`Notifications${dueCount ? `, ${dueCount} due` : ''}`} className="relative rounded-md p-2.5 text-muted hover:bg-line/5 hover:text-fg">
                <Bell className="h-[18px] w-[18px]" />
                {dueCount > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-strong" />}
              </button>
            )}>
              {(close) => (
                <div className="w-72 p-1">
                  <p className="eyebrow px-2.5 py-2">Reminders today</p>
                  {reminders.length === 0 ? <p className="px-2.5 pb-3 text-sm text-muted">No pending reminders.</p> : reminders.map((r) => (
                    <Link key={r.id} href="/home" onClick={close} className="flex items-center justify-between gap-3 rounded-md px-2.5 py-2 text-sm hover:bg-line/5">
                      <span className="truncate">{r.name}</span>
                      <span className={cn('shrink-0 text-xs tabular-nums', r.due ? 'text-amber-strong' : 'text-muted')}>{fmtTime(r.time)}</span>
                    </Link>
                  ))}
                  <div className="mt-1 border-t border-line/10 pt-1"><Link href="/settings/notifications" onClick={close} className="block rounded-md px-2.5 py-2 text-sm text-muted hover:bg-line/5 hover:text-fg">Notification settings</Link></div>
                </div>
              )}
            </Popover>
            <Link href="/profile" aria-label="Profile" aria-current={path==='/profile'?'page':undefined} className="rounded-full p-1 hover:bg-line/5"><Avatar /></Link>
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-6 md:pb-16 md:pt-10">{children}</main>
      <nav aria-label="Main" className="safe-b fixed inset-x-2 bottom-2 z-30 grid grid-cols-6 rounded-2xl border border-line/20 bg-surface shadow-soft md:hidden">
        {NAV.map(({ href, label, Icon }) => (
          <Link key={href} href={href} aria-current={path === href || (href === '/deen' && path.startsWith('/deen/')) ? 'page' : undefined} className={cn('m-0.5 flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl text-[11px] transition', path === href || (href === '/deen' && path.startsWith('/deen/')) ? 'bg-accent-strong/10 text-accent-strong' : 'text-muted hover:bg-elevated/40')}>
            <Icon className="h-5 w-5" aria-hidden />{label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
