'use client';

import { Bell, BellOff, Check, Moon, Pencil, Play } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from './data';
import { Button, Dialog, Field, Input, Select, Switch, useToast } from './ui';
import { formatTime } from '@/lib/dates';
import { habitDayStates } from '@/lib/schedule';
import type { Habit } from '@/lib/types';
import { cn } from '@/lib/utils';
import { createClient } from '@/lib/supabase/client';
import { BUILT_IN_ADHAN, builtInAdhan, defaultAdhanForPrayer } from '@/lib/adhan-audio';
import { saveNotificationPrefs } from '@/app/actions';
import { registerPushSubscription } from '@/lib/push-client';

const PRAYERS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const;
type PrayerName = (typeof PRAYERS)[number];
type SalahSettings = {
  enabled: boolean;
  reminder: '0' | '5' | '10' | '15' | 'custom';
  customMinutes: number;
  adhanEnabled: boolean;
  adhan: string;
};
type UserAdhan = { id: string; title: string; storage_path: string };

const SETTINGS_KEY = 'momin-salah-settings';
const readSettings = (): Record<string, SalahSettings> => {
  try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'); } catch { return {}; }
};
const defaultSettings = (prayer: PrayerName): SalahSettings => ({
  enabled: true,
  reminder: '10',
  customMinutes: 20,
  adhanEnabled: true,
  adhan: prayer === 'Fajr' ? 'adhan-aishatu98' : 'default',
});

export function SalahSection() {
  const { habits, versionsBy, compsBy, today, profile, prayerTimes, record, isBusy, notif } = useApp();
  const toast = useToast();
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
        <p className="mt-1 text-xs text-muted">Adhan: {notif.enabled && typeof Notification !== 'undefined' && Notification.permission === 'granted' ? 'Notifications Enabled' : 'Notifications Disabled'} · Background Playback Limited</p>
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
                <button type="button" onClick={() => setEditing(name)} aria-label={`Edit ${name} prayer settings`} className="rounded-md p-2 text-muted hover:bg-line/5 hover:text-fg"><Pencil className="h-4 w-4" /></button>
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
  const [settings, setSettings] = useState<SalahSettings>(() => ({ ...defaultSettings(prayer), ...(readSettings()[prayer] ?? {}) }));
  const [defaultAdhan, setDefaultAdhan] = useState(defaultAdhanForPrayer('Dhuhr'));
  const [library, setLibrary] = useState<UserAdhan[]>([]);
  const [upload, setUpload] = useState<File | null>(null);
  const [uploadPreview, setUploadPreview] = useState<string | null>(null);
  const [savedAudioUrl, setSavedAudioUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const supabase = createClient();
        const [settingsResult, libraryResult, preferenceResult] = await Promise.all([
          supabase.from('salah_notification_settings').select('notifications_enabled,reminder_minutes,adhan_enabled,adhan_source,adhan_url').eq('user_id', profile.id).eq('prayer_key', prayer).maybeSingle(),
          supabase.from('adhan_audio_library').select('id,title,storage_path').eq('user_id', profile.id).order('created_at', { ascending: true }),
          supabase.from('adhan_audio_preferences').select('default_source').eq('user_id', profile.id).maybeSingle(),
        ]);
        if (!active) return;
        if (settingsResult.error || libraryResult.error || preferenceResult.error) throw settingsResult.error || libraryResult.error || preferenceResult.error;
        if (preferenceResult.data?.default_source) setDefaultAdhan(preferenceResult.data.default_source);
        const tracks = libraryResult.data ?? [];
        setLibrary(tracks);
        const saved = settingsResult.data;
        if (saved) {
          let selected = saved.adhan_source || defaultAdhanForPrayer(prayer);
          if (selected === 'user-upload') {
            const userTrack = tracks.find((track) => track.storage_path === saved.adhan_url);
            if (userTrack) {
              selected = userTrack.id;
              const signed = await supabase.storage.from('adhan-audio').createSignedUrl(userTrack.storage_path, 3600);
              if (signed.error) throw signed.error;
              if (active) setSavedAudioUrl(signed.data.signedUrl);
            }
          }
          const minutes = Number(saved.reminder_minutes);
          setSettings({
            enabled: saved.notifications_enabled,
            reminder: [0, 5, 10, 15].includes(minutes) ? String(minutes) as SalahSettings['reminder'] : 'custom',
            customMinutes: minutes,
            adhanEnabled: saved.adhan_enabled,
            adhan: selected,
          });
        }
      } catch (error) {
        console.error('[adhan] Could not load prayer audio settings', error);
        if (active) toast('error', 'Could not load Adhan settings.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [profile.id, prayer, toast]);

  useEffect(() => () => {
    if (uploadPreview) URL.revokeObjectURL(uploadPreview);
  }, [uploadPreview]);

  const effectiveAdhan = settings.adhan === 'default' ? defaultAdhan : settings.adhan;
  const selectedBuiltIn = builtInAdhan(effectiveAdhan);
  const selectedUserTrack = library.find((track) => track.id === settings.adhan);
  const previewSrc = settings.adhan === 'new-upload' ? uploadPreview : selectedBuiltIn?.src ?? savedAudioUrl;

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
      } else if (settings.enabled && Notification.permission === 'denied') toast('error', 'Notifications are blocked in browser settings.');

      const supabase = createClient();
      let selectedSource = settings.adhan;
      let selectedUrl: string | null = null;
      const preferenceResult = await supabase.from('adhan_audio_preferences').upsert({
        user_id: profile.id,
        default_source: defaultAdhan,
      }, { onConflict: 'user_id' });
      if (preferenceResult.error) throw preferenceResult.error;
      if (settings.adhan === 'new-upload') {
        if (!upload) throw new Error('Choose an MP3 file before saving.');
        if (library.length >= 2) throw new Error('The library can contain up to five recordings.');
        const header = new Uint8Array(await upload.slice(0, 3).arrayBuffer());
        const hasId3Tag = header[0] === 0x49 && header[1] === 0x44 && header[2] === 0x33;
        const hasMpegFrame = header[0] === 0xff && (header[1] & 0xe0) === 0xe0;
        if (!hasId3Tag && !hasMpegFrame) throw new Error('The selected file does not appear to be a valid MP3.');
        const storagePath = `${profile.id}/${crypto.randomUUID()}.mp3`;
        const uploaded = await supabase.storage.from('adhan-audio').upload(storagePath, upload, { contentType: 'audio/mpeg', upsert: false });
        if (uploaded.error) throw uploaded.error;
        const inserted = await supabase.from('adhan_audio_library').insert({
          user_id: profile.id,
          title: upload.name.replace(/\.mp3$/i, '').slice(0, 80) || 'My Adhan',
          storage_path: storagePath,
        }).select('id,title,storage_path').single();
        if (inserted.error) {
          const cleanup = await supabase.storage.from('adhan-audio').remove([storagePath]);
          if (cleanup.error) console.error('[adhan] Could not remove uploaded audio after saving its library entry failed', cleanup.error);
          throw inserted.error;
        }
        setLibrary((tracks) => [...tracks, inserted.data]);
        setSettings((current) => ({ ...current, adhan: inserted.data.id }));
        setUpload(null);
        selectedSource = 'user-upload';
        selectedUrl = storagePath;
      } else if (selectedUserTrack) {
        selectedSource = 'user-upload';
        selectedUrl = selectedUserTrack.storage_path;
      } else if (!selectedBuiltIn) {
        selectedSource = 'system';
      }
      const all = readSettings();
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...all, [prayer]: settings }));
      const result = await supabase.from('salah_notification_settings').upsert({
        user_id: profile.id,
        prayer_key: prayer,
        notifications_enabled: settings.enabled,
        reminder_minutes: settings.reminder === 'custom' ? settings.customMinutes : Number(settings.reminder),
        adhan_enabled: settings.adhanEnabled,
        adhan_source: selectedSource,
        adhan_url: selectedUrl,
      }, { onConflict: 'user_id,prayer_key' });
      if (result.error) throw result.error;
      if (settings.enabled) {
        const preferencesSaved = await saveNotificationPrefs({ ...notif, enabled: true });
        if (!preferencesSaved.ok) throw new Error(preferencesSaved.error);
        setNotif({ ...notif, enabled: true, preferences: notif.preferences });
      }
      window.dispatchEvent(new Event('momin-prayer-settings-changed'));
      toast('ok', `${prayer} settings saved`);
      onClose();
    } catch (error) {
      console.error('[adhan] Could not save prayer settings', error);
      toast('error', 'Could not save prayer settings.');
    } finally {
      setSaving(false);
    }
  };

  const preview = () => {
    if (!previewSrc) {
      toast('error', 'Choose an audio recording to preview.');
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) void audio.play().catch(() => toast('error', 'The selected audio could not be played.'));
    else audio.pause();
  };

  const chooseAudio = (selected: string) => {
    setSettings({ ...settings, adhan: selected });
    if (selected !== 'new-upload') setUpload(null);
    setSavedAudioUrl(null);
    const track = library.find((item) => item.id === selected);
    if (track) void createClient().storage.from('adhan-audio').createSignedUrl(track.storage_path, 3600).then(({ data, error }) => {
      if (error) {
        console.error('[adhan] Could not create a preview link for the selected recording', error);
        toast('error', 'Could not load the selected Adhan recording.');
      } else setSavedAudioUrl(data.signedUrl);
    });
  };

  const sourceUrl = selectedBuiltIn?.id === 'adhan-aqib-azeez'
    ? 'https://commons.wikimedia.org/wiki/File:The_Adhan_-_Muslim_Call_to_Prayer_-_Aaqib_Azeez.mp3'
    : selectedBuiltIn?.id === 'adhan-aishatu98'
      ? 'https://commons.wikimedia.org/wiki/File:Adhan.ogg'
      : 'https://commons.wikimedia.org/wiki/File:Beautiful_adhan.ogg';

  return (
    <Dialog open onClose={onClose} title="Adhan & Prayer Notifications" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save} disabled={loading || saving}>{saving ? 'Saving…' : 'Save settings'}</Button></>}>
      <div className="space-y-5">
        {loading && <p className="text-sm text-muted">Loading saved settings…</p>}
        <div className="rounded-md border border-line/10 p-4">
          <p className="eyebrow">{prayer}</p>
          <p className="serif mt-2 text-2xl">{prayerTimes?.[prayer] ? formatTime(prayerTimes[prayer], profile.time_format === '12h') : 'Set your location'}</p>
        </div>
        <div className="flex items-center justify-between gap-4"><div><p className="text-sm font-medium">Notifications</p><p className="text-xs text-muted">Enable reminders for this prayer</p></div><Switch label={`Enable ${prayer} notifications`} checked={settings.enabled} onChange={(enabled) => setSettings({ ...settings, enabled })} /></div>
        <Field label="Reminder timing">
          {(id) => <Select id={id} value={settings.reminder} onChange={(event) => setSettings({ ...settings, reminder: event.target.value as SalahSettings['reminder'] })}>
            <option value="0">At prayer time</option><option value="5">5 minutes before</option><option value="10">10 minutes before</option><option value="15">15 minutes before</option><option value="custom">Custom reminder</option>
          </Select>}
        </Field>
        {settings.reminder === 'custom' && <Field label="Minutes before prayer">{(id) => <Input id={id} type="number" min={1} max={1440} value={settings.customMinutes} onChange={(event) => setSettings({ ...settings, customMinutes: Number(event.target.value) })} />}</Field>}
        <div className="h-px bg-line/10" />
        <div className="flex items-center justify-between gap-4"><div><p className="text-sm font-medium">Adhan sound</p><p className="text-xs text-muted">Play audio when MOMIN is open and playback is allowed</p></div><Switch label={`Enable ${prayer} Adhan sound`} checked={settings.adhanEnabled} onChange={(adhanEnabled) => setSettings({ ...settings, adhanEnabled })} /></div>
        <Field label="Audio selection">
          {(id) => <Select id={id} value={settings.adhan} onChange={(event) => chooseAudio(event.target.value)}>
            <option value="default">Use default Adhan</option>
            {BUILT_IN_ADHAN.map((track) => <option key={track.id} value={track.id}>{track.title} — {track.artist}</option>)}
            {library.map((track) => <option key={track.id} value={track.id}>{track.title} — My upload</option>)}
            {upload && <option value="new-upload">{upload.name} — New upload</option>}
            <option value="system">System notification sound</option>
          </Select>}
        </Field>
        <Field label="Default Adhan recording">
          {(id) => <Select id={id} value={defaultAdhan} onChange={(event) => setDefaultAdhan(event.target.value)}>
            {BUILT_IN_ADHAN.map((track) => <option key={track.id} value={track.id}>{track.title} — {track.artist}</option>)}
            <option value="system">System notification sound</option>
          </Select>}
        </Field>
        <div className="space-y-3">
          {library.length < 2 && <Input aria-label={`Upload Adhan MP3 for ${prayer}`} type="file" accept=".mp3,audio/mpeg" onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            if (file.size > 10 * 1024 * 1024) { toast('error', 'Choose an audio file no larger than 10 MB.'); return; }
            if (!file.name.toLowerCase().endsWith('.mp3') || !['audio/mpeg', 'audio/mp3', 'application/octet-stream', ''].includes(file.type)) { toast('error', 'Upload an MP3 recording.'); return; }
            setUpload(file);
            setUploadPreview(URL.createObjectURL(file));
            setSettings({ ...settings, adhan: 'new-upload' });
          }} />}
          {previewSrc && <audio ref={audioRef} src={previewSrc} controls preload="none" className="w-full" />}
          <Button size="sm" onClick={preview} disabled={!previewSrc}><Play className="h-4 w-4" />Preview</Button>
          {library.length >= 2 && <p className="text-xs text-muted">Your library has reached its limit of five recordings, including the three built-in options.</p>}
        </div>
        <div className="rounded-md border border-line/10 p-3 text-xs leading-5 text-muted">
          <p>Audio plays only when MOMIN is open and your browser allows it. When closed or restricted, a supported system notification may appear; full-length audio playback is not guaranteed.</p>
          {selectedBuiltIn && <p className="mt-2">Credit: {selectedBuiltIn.credit} · {selectedBuiltIn.license}. <a className="underline" href={sourceUrl} target="_blank" rel="noreferrer">Source</a></p>}
        </div>
      </div>
    </Dialog>
  );
}
