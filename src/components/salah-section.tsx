'use client';

import { Bell, BellOff, Check, Moon, Pencil } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from './data';
import { Button, Dialog, Field, Input, Select, Switch, useToast } from './ui';
import { formatTime } from '@/lib/dates';
import { habitDayStates } from '@/lib/schedule';
import type { Habit } from '@/lib/types';
import { cn } from '@/lib/utils';
import { createClient } from '@/lib/supabase/client';
import { saveNotificationPrefs } from '@/app/actions';
import { registerPushSubscription } from '@/lib/push-client';

const PRAYERS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const;
type PrayerName = (typeof PRAYERS)[number];
type SalahSettings = {
  enabled: boolean;
  reminder: '0' | '5' | '10' | '15' | 'custom';
  customMinutes: number;
};

const defaultSettings: SalahSettings = {
  enabled: true,
  reminder: '10',
  customMinutes: 20,
};

export function SalahSection() {
  const { habits, versionsBy, compsBy, today, profile, prayerTimes, record, isBusy } = useApp();
  const [editing, setEditing] = useState<PrayerName | null>(null);
  const salah = useMemo(() => habits.filter((habit) => !!habit.prayer_key), [habits]);

  const cards = PRAYERS.map((name) => {
    const habit = salah.find((item) => item.prayer_key === name) ?? null;
    const cell = habit
      ? habitDayStates(versionsBy.get(habit.id) ?? [], compsBy.get(habit.id) ?? new Map(), today, today, today, profile.week_start)[0]
      : { state: 'pending' as const };
    return { name, habit, cell };
  });

  return (
    <section aria-labelledby="daily-salah-heading" className="min-w-0 space-y-3">
      <div>
        <h2 id="daily-salah-heading" className="serif text-2xl">Daily Salah</h2>
        <p className="mt-1 text-sm text-muted">Stay connected with your five daily prayers.</p>
        <p className="mt-1 text-xs text-muted">Manage notification timing for each prayer below.</p>
      </div>
      <ul className="space-y-2.5">
        {cards.map(({ name, habit, cell }) => {
          const done = cell.state === 'completed';
          const time = prayerTimes?.[name];
          return (
            <li key={name} className={cn('flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-line/10 bg-surface/65 px-4 py-3.5 shadow-soft backdrop-blur-xl', done && 'bg-surface/45')}>
              <button type="button" role="checkbox" aria-checked={done} aria-label={`Mark ${name} ${done ? 'incomplete' : 'complete'}`} disabled={!habit || isBusy(habit.id, today)}
                onClick={() => habit && void record({ habit_id: habit.id, date: today, done: !done })}
                className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition disabled:opacity-60', done ? 'border-accent-strong bg-accent text-accent-ink' : 'border-line/25 text-transparent hover:border-amber-strong/70')}>
                <Check className="h-[18px] w-[18px]" strokeWidth={2.5} />
              </button>
              <div className="flex min-w-0 flex-1 basis-40 items-center gap-3">
                <Moon className="h-4 w-4 shrink-0 text-accent-strong/80" />
                <div className="min-w-0">
                  <p className={cn('font-medium', done && 'text-muted line-through decoration-line/30')}>{name}</p>
                  <p className="text-xs text-muted">{time ? formatTime(time, profile.time_format === '12h') : 'Set your location'}</p>
                </div>
              </div>
              <div className="ml-auto flex items-center gap-2">
                <span className="text-muted" title="Notification status">{habit ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}</span>
                <button type="button" onClick={() => setEditing(name)} aria-label={`Edit ${name} prayer notification settings`} className="rounded-md p-2 text-muted hover:bg-line/5 hover:text-fg"><Pencil className="h-4 w-4" /></button>
              </div>
            </li>
          );
        })}
      </ul>
      {editing && <SalahSettingsDialog prayer={editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

function SalahSettingsDialog({ prayer, onClose }: { prayer: PrayerName; onClose: () => void }) {
  const { prayerTimes, profile, notif, setNotif } = useApp();
  const toast = useToast();
  const [settings, setSettings] = useState<SalahSettings>(defaultSettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    void createClient().from('salah_notification_settings')
      .select('notifications_enabled,reminder_minutes')
      .eq('user_id', profile.id).eq('prayer_key', prayer).maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          console.error('[prayer-notifications] Could not load prayer settings', error);
          toast('error', 'Could not load prayer notification settings.');
        } else if (data) {
          const minutes = Number(data.reminder_minutes);
          setSettings({
            enabled: data.notifications_enabled,
            reminder: [0, 5, 10, 15].includes(minutes) ? String(minutes) as SalahSettings['reminder'] : 'custom',
            customMinutes: minutes,
          });
        }
        setLoading(false);
      });
    return () => { active = false; };
  }, [profile.id, prayer, toast]);

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      if (!('Notification' in window)) {
        toast('error', 'Browser notifications are not supported here.');
      } else if (settings.enabled && Notification.permission === 'default') {
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') toast('error', 'Notification permission was not granted.');
        else {
          try { await registerPushSubscription(); }
          catch (error) {
            console.error('[notifications] Background push registration failed', error);
            toast('error', 'Background push is unavailable. Reminders can appear while MOMIN is open.');
          }
        }
      } else if (settings.enabled && Notification.permission === 'granted') {
        try { await registerPushSubscription(); }
        catch (error) {
          console.error('[notifications] Background push registration failed', error);
          toast('error', 'Background push is unavailable. Reminders can appear while MOMIN is open.');
        }
      } else if (settings.enabled && Notification.permission === 'denied') {
        toast('error', 'Notifications are blocked in browser settings.');
      }

      const { error } = await createClient().from('salah_notification_settings').upsert({
        user_id: profile.id,
        prayer_key: prayer,
        notifications_enabled: settings.enabled,
        reminder_minutes: settings.reminder === 'custom' ? settings.customMinutes : Number(settings.reminder),
      }, { onConflict: 'user_id,prayer_key' });
      if (error) throw error;

      if (settings.enabled) {
        const preferencesSaved = await saveNotificationPrefs({ ...notif, enabled: true });
        if (!preferencesSaved.ok) throw new Error(preferencesSaved.error);
        setNotif({ ...notif, enabled: true, preferences: notif.preferences });
      }
      window.dispatchEvent(new Event('momin-prayer-settings-changed'));
      toast('ok', `${prayer} settings saved`);
      onClose();
    } catch (error) {
      console.error('[prayer-notifications] Could not save prayer settings', error);
      toast('error', 'Could not save prayer notification settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={onClose} title="Prayer notifications" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save} disabled={loading || saving}>{saving ? 'Saving…' : 'Save settings'}</Button></>}>
      <div className="space-y-5">
        {loading && <p className="text-sm text-muted">Loading saved settings…</p>}
        <div className="rounded-md border border-line/10 p-4">
          <p className="eyebrow">{prayer}</p>
          <p className="serif mt-2 text-2xl">{prayerTimes?.[prayer] ? formatTime(prayerTimes[prayer], profile.time_format === '12h') : 'Set your location'}</p>
        </div>
        <div className="flex items-center justify-between gap-4"><div><p className="text-sm font-medium">Notifications</p><p className="text-xs text-muted">Send a reminder for this prayer</p></div><Switch label={`Enable ${prayer} notifications`} checked={settings.enabled} onChange={(enabled) => setSettings({ ...settings, enabled })} /></div>
        <Field label="Reminder timing">
          {(id) => <Select id={id} value={settings.reminder} onChange={(event) => setSettings({ ...settings, reminder: event.target.value as SalahSettings['reminder'] })}>
            <option value="0">At prayer time</option><option value="5">5 minutes before</option><option value="10">10 minutes before</option><option value="15">15 minutes before</option><option value="custom">Custom reminder</option>
          </Select>}
        </Field>
        {settings.reminder === 'custom' && <Field label="Minutes before prayer">{(id) => <Input id={id} type="number" min={1} max={1440} value={settings.customMinutes} onChange={(event) => setSettings({ ...settings, customMinutes: Number(event.target.value) })} />}</Field>}
      </div>
    </Dialog>
  );
}
