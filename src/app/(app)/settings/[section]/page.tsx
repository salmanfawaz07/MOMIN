'use client';
import { Capacitor } from '@capacitor/core';
import Link from 'next/link';
import { notFound, useParams, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { saveNotificationPrefs, setAvatar, updateCommunityProfile, updatePreferences } from '@/app/actions';
import { registerPushSubscription } from '@/lib/push-client';
import { useApp } from '@/components/data';
import { Avatar } from '@/components/shell';
import { PasswordInput, siteUrl } from '@/components/auth-bits';
import { Button, ConfirmDialog, Field, Input, Segmented, Select, Switch, Textarea, useToast } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';
import { passwordSchema } from '@/lib/schemas.ts';
import type { Profile } from '@/lib/types';
import { prayerTimeFor, type PrayerName } from '@/lib/prayer-times';
import { formatTime } from '@/lib/dates.ts';
import { cn } from '@/lib/utils';
import { ThemePicker } from '@/components/theme-picker';
import { resolveTheme } from '@/lib/themes';
import { PrayerLocationEditor } from '@/components/prayer-location-editor';

const SECTIONS: [string, string][] = [['personal', 'Personal details'], ['appearance', 'Appearance'], ['achievements', 'Achievements'], ['notifications', 'Notifications'], ['prayer', 'Prayer and location'], ['datetime', 'Date and time'], ['privacy', 'Privacy and security'], ['account', 'Account management']];
const Panel = ({ children }: { children: ReactNode }) => <div className="card space-y-5 p-6">{children}</div>;
type CommunityProfilePreferences = {
  username: string;
  bio: string;
  visibility: 'public' | 'private';
  show_posts: boolean;
  show_achievements: boolean;
};

function usePrefs() {
  const { profile, setProfile } = useApp();
  const toast = useToast();
  return async (patch: Partial<Profile>, ok = 'Saved') => {
    const next = { ...profile, ...patch };
    const theme = resolveTheme(next.theme);
    const r = await updatePreferences({ display_name: next.display_name, timezone: next.timezone, week_start: next.week_start, date_format: next.date_format, time_format: next.time_format, theme });
    if (!r.ok) { toast('error', r.error); return false; }
    setProfile({ ...next, theme }); toast('ok', ok); return true;
  };
}

function CommunityProfileSettings({ userId }: { userId: string }) {
  const toast = useToast();
  const [values, setValues] = useState<CommunityProfilePreferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    createClient().from('community_profiles')
      .select('username,bio,visibility,show_posts,show_achievements')
      .eq('user_id', userId).maybeSingle()
      .then(({ data, error: loadError }) => {
        if (!active) return;
        if (loadError) setError('Could not load community profile settings.');
        else if (data) setValues(data as CommunityProfilePreferences);
        else setError('Community profile settings are unavailable. Apply the community database migrations.');
        setLoading(false);
      });
    return () => { active = false; };
  }, [userId]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!values) return;
    setBusy(true);
    const next = { ...values, username: values.username.trim().toLowerCase(), bio: values.bio.trim() };
    const result = await updateCommunityProfile(next);
    setBusy(false);
    if (!result.ok) { toast('error', result.error); return; }
    setValues(next);
    toast('ok', 'Community profile saved');
  };

  return (
    <section className="space-y-4 border-t border-line/10 pt-5">
      <div>
        <h2 className="font-sans text-base font-semibold">Community profile</h2>
        <p className="mt-1 text-sm text-muted">Choose how people can find and view you in the Community.</p>
      </div>
      {loading ? <p className="text-sm text-muted">Loading community profile settings…</p>
        : error ? <p role="alert" className="text-sm text-danger">{error}</p>
        : values && <form className="space-y-4" onSubmit={save}>
          <Field label="Username" hint="Use 3–30 lowercase letters, numbers, or underscores.">{id => <Input id={id} minLength={3} maxLength={30} pattern="[a-zA-Z0-9_]{3,30}" value={values.username} onChange={event => setValues({ ...values, username: event.target.value })} />}</Field>
          <Field label="Bio">{id => <Textarea id={id} maxLength={500} value={values.bio} onChange={event => setValues({ ...values, bio: event.target.value })} placeholder="A short introduction (optional)" />}</Field>
          <Field label="Profile visibility">{id => <Select id={id} value={values.visibility} onChange={event => setValues({ ...values, visibility: event.target.value as CommunityProfilePreferences['visibility'] })}><option value="private">Private — only you</option><option value="public">Public — discoverable in People</option></Select>}</Field>
          <Switch label="Show my posts on my profile" checked={values.show_posts} onChange={show_posts => setValues({ ...values, show_posts })} />
          <Switch label="Show achievements publicly" checked={values.show_achievements} onChange={show_achievements => setValues({ ...values, show_achievements })} />
          <p className="text-xs text-muted">Your email, habits, goals, prayer preferences, and private account data are never shown on your community profile.</p>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button type="submit" variant="primary" loading={busy}>Save community profile</Button>
            {values.visibility === 'public' && <Link className="text-sm text-accent-strong underline underline-offset-4" href={`/community/u/${values.username}`}>View public profile</Link>}
          </div>
        </form>}
    </section>
  );
}

function Personal() {
  const { profile, setProfile } = useApp();
  const save = usePrefs();
  const toast = useToast();
  const [name, setName] = useState(profile.display_name);
  const [email, setEmail] = useState(profile.email ?? '');
  const [busy, setBusy] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const upload = async (f: File) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) { toast('error', 'Use a JPEG, PNG or WebP image.'); return; }
    if (f.size > 2 * 1024 * 1024) { toast('error', 'Image must be 2 MB or smaller.'); return; }
    setBusy('avatar');
    const sb = createClient();
    const path = `${profile.id}/avatar-${Date.now()}.${f.type.split('/')[1]}`;
    const up = await sb.storage.from('avatars').upload(path, f, { contentType: f.type, upsert: true });
    if (up.error) { toast('error', 'Upload failed. Try again.'); setBusy(null); return; }
    const url = sb.storage.from('avatars').getPublicUrl(path).data.publicUrl;
    const r = await setAvatar(url);
    if (!r.ok) toast('error', r.error); else { setProfile({ ...profile, avatar_url: url }); toast('ok', 'Avatar updated'); }
    setBusy(null);
  };
  const removeAvatar = async () => {
    setBusy('avatar');
    const r = await setAvatar(null);
    if (r.ok) { setProfile({ ...profile, avatar_url: null }); toast('ok', 'Avatar removed'); } else toast('error', r.error);
    setBusy(null);
  };
  const changeEmail = async () => {
    setBusy('email');
    const { error } = await createClient().auth.updateUser({ email: email.trim().toLowerCase() }, { emailRedirectTo: `${siteUrl()}/auth/callback?next=/settings/personal` });
    setBusy(null);
    error ? toast('error', 'Could not change the email address.') : toast('ok', 'Confirmation links were sent to the email addresses involved');
  };
  return (
    <Panel>
      <div className="flex items-center gap-4">
        <Avatar size={64} />
        <div className="flex gap-2">
          <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ''; }} />
          <Button size="sm" loading={busy === 'avatar'} onClick={() => file.current?.click()}>Upload</Button>
          {profile.avatar_url && <Button size="sm" variant="ghost" disabled={busy === 'avatar'} onClick={removeAvatar}>Remove</Button>}
        </div>
      </div>
      <Field label="Display name">{(id) => <Input id={id} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />}</Field>
      <Button variant="primary" disabled={!name.trim() || name.trim() === profile.display_name} onClick={() => save({ display_name: name.trim() })}>Save</Button>
      <hr className="hairline" />
      <Field label="Email" hint="Changing your email requires confirmation.">{(id) => <Input id={id} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
      <Button loading={busy === 'email'} disabled={!email.trim() || email.trim().toLowerCase() === profile.email} onClick={changeEmail}>Change email</Button>
      <CommunityProfileSettings userId={profile.id} />
    </Panel>
  );
}

function Appearance() {
  const { profile } = useApp();
  const save = usePrefs();
  return <Panel><div><h2 className="font-sans text-base font-semibold">Color theme</h2><p className="mt-1 text-sm text-muted">Your choice is saved to your profile and restored when you sign in on another device.</p></div><ThemePicker value={resolveTheme(profile.theme)} onChange={(theme) => { void save({ theme }); }} /></Panel>;
}

function Achievements() {
  const [definitions,setDefinitions]=useState<any[]>([]);
  const [earned,setEarned]=useState<Map<string,any>>(new Map());
  useEffect(()=>{
    (async()=>{
      const sb=createClient();
      const [a,u]=await Promise.all([
        sb.from('achievements').select('*').eq('active',true).order('category').order('threshold'),
        sb.from('user_achievements').select('achievement_key,earned_at,progress'),
      ]);
      setDefinitions(a.data??[]);
      setEarned(new Map((u.data??[]).map((x:any)=>[x.achievement_key,x])));
    })();
  },[]);
  const unlockedCount=[...earned.keys()].filter((key)=>definitions.some((a)=>a.key===key)).length;
  const categories=[...new Set(definitions.map((a)=>a.category ?? 'Special'))];
  return <Panel>
    <div className="flex items-end justify-between gap-3"><div><p className="eyebrow">Achievement gallery</p><h2 className="serif mt-1 text-2xl">{unlockedCount} unlocked</h2></div><p className="text-sm text-muted">{definitions.length} available</p></div>
    {categories.map((category)=><section key={category} className="space-y-3 border-t border-line/10 pt-5">
      <h3 className="eyebrow">{category}</h3>
      <div className="grid gap-3 sm:grid-cols-2">{definitions.filter((a)=>(a.category ?? 'Special')===category).map(a=>{
        const record=earned.get(a.key);
        const unlocked=!!record;
        const target=Number(a.target_value ?? a.threshold ?? 1);
        const progress=unlocked?target:Number(record?.progress ?? 0);
        const ratio=Math.max(0,Math.min(1,progress/target));
        return <article key={a.key} className={cn('rounded-md border p-4',unlocked?'border-accent-strong/30 bg-accent-strong/5 shadow-[0_0_24px_rgba(192,160,92,.08)]':'border-line/10 opacity-60')}>
          <div className="flex items-start justify-between gap-3"><div><p className="eyebrow">{unlocked?'Unlocked':'Locked'}</p><h4 className="serif mt-2 text-xl">{a.title}</h4></div><span className="text-accent-strong">✦</span></div>
          <p className="mt-2 text-sm text-muted">{a.description}</p>
          <p className="mt-3 text-xs text-muted">Requirement: {a.unlock_description ?? a.description}</p>
          {!unlocked&&<div className="mt-3"><div className="h-1.5 overflow-hidden rounded-full bg-line/10"><div className="h-full rounded-full bg-accent-strong" style={{width:`${ratio*100}%`}} /></div><p className="mt-1 text-[11px] text-muted">{progress}/{target}</p></div>}
          {unlocked&&record?.earned_at&&<p className="mt-3 text-[11px] text-accent-strong">Unlocked {new Intl.DateTimeFormat(undefined,{year:'numeric',month:'short',day:'numeric'}).format(new Date(record.earned_at))}</p>}
        </article>;
      })}</div>
    </section>)}
  </Panel>;
}

function DateTime() {
  const { profile } = useApp();
  const save = usePrefs();
  const zones: string[] = (() => { try { const z = (Intl as any).supportedValuesOf('timeZone') as string[]; return z.includes(profile.timezone) ? z : [profile.timezone, ...z]; } catch { return [profile.timezone]; } })();
  return (
    <Panel>
      <Field label="Timezone" hint="Decides which calendar day a completion belongs to.">{(id) => <Select id={id} value={profile.timezone} onChange={(e) => save({ timezone: e.target.value })}>{zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}</Select>}</Field>
      <div className="space-y-2"><p className="text-[13px] font-medium">Week starts on</p><Segmented label="Week starts on" value={profile.week_start} onChange={(week_start) => save({ week_start })} options={[{ value: 1, label: 'Monday' }, { value: 0, label: 'Sunday' }, { value: 6, label: 'Saturday' }]} /></div>
      <div className="space-y-2"><p className="text-[13px] font-medium">Date format</p><Segmented label="Date format" value={profile.date_format} onChange={(date_format) => save({ date_format })} options={[{ value: 'DMY', label: 'DD/MM/YYYY' }, { value: 'MDY', label: 'MM/DD/YYYY' }, { value: 'YMD', label: 'YYYY-MM-DD' }]} /></div>
      <div className="space-y-2"><p className="text-[13px] font-medium">Time format</p><Segmented label="Time format" value={profile.time_format} onChange={(time_format) => save({ time_format })} options={[{ value: '24h', label: '24-hour' }, { value: '12h', label: '12-hour' }]} /></div>
    </Panel>
  );
}

function Prayer() {
  const [location,setLocation]=useState('');
  return <Panel><div><h2 className="font-sans text-base font-semibold">Prayer preferences</h2><p className="mt-1 text-sm text-muted">Use your device location or search for a place. Prayer times use saved coordinates, timezone, calculation method, and Asr convention.</p><p className="mt-2 text-xs leading-5 text-muted">Qibla Finder uses your saved location and live device compass. Some iOS browsers require motion permission after tapping Start live compass. Without a compass heading, MOMIN still shows the calculated bearing.</p></div><PrayerLocationEditor onSaved={choice=>setLocation(choice.location_name)}/>{location&&<p role="status" className="text-sm text-accent-strong">Prayer location saved: {location}</p>}</Panel>;
}

function Notifications() {
  const { notif, setNotif, habits, latest, prayerPreferences, prayerTimes } = useApp();
  const toast = useToast();
  const [nativeApp, setNativeApp] = useState(false);
  const supported = !nativeApp && typeof Notification !== 'undefined';
  const [perm, setPerm] = useState<NotificationPermission | 'unsupported'>('unsupported');
  useEffect(() => {
    const isNative = Capacitor.isNativePlatform();
    setNativeApp(isNative);
    setPerm(isNative || typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);
  }, []);
  const persist = async (n: typeof notif) => { const r = await saveNotificationPrefs(n); if (!r.ok) { toast('error', r.error); return; } setNotif(n); };
  const toggle = async (on: boolean) => {
    if (on) {
      if (!supported) { toast('error', 'This browser does not support notifications.'); return; }
      let p = Notification.permission;
      if (p === 'default') p = await Notification.requestPermission();
      setPerm(p);
      if (p !== 'granted') { toast('error', 'Notification permission was not granted.'); return; }
      try {
        await registerPushSubscription();
      } catch (cause) {
        toast('error', cause instanceof Error ? `${cause.message} Reminders can only appear while MOMIN is open.` : 'Background push registration failed. Reminders can only appear while MOMIN is open.');
      }
    }
    persist({ ...notif, enabled: on });
  };
  const muted = new Set(notif.preferences.muted_habits ?? []);
  const setMuted = (id: string, on: boolean) => { const s = new Set(muted); on ? s.delete(id) : s.add(id); persist({ ...notif, preferences: { ...notif.preferences, muted_habits: [...s] } }); };
  const mutedPrayers = new Set(notif.preferences.muted_prayers ?? []);
  const setPrayerMuted = (name: PrayerName, on: boolean) => { const s = new Set(mutedPrayers); on ? s.delete(name) : s.add(name); persist({ ...notif, preferences: { ...notif.preferences, muted_prayers: [...s] } }); };
  return (
    <Panel>
      <div className="flex items-center justify-between gap-4"><div><p className="text-sm font-medium">Reminders</p><p className={perm === 'granted' ? 'text-xs text-accent-strong' : perm === 'default' || perm === 'denied' ? 'text-xs text-amber-strong' : 'text-xs text-muted'}>{nativeApp ? 'Native notifications are not configured in this app yet' : perm === 'unsupported' ? 'Not supported by this browser' : perm === 'denied' ? 'Blocked in your browser settings' : perm === 'granted' ? 'Permission granted' : 'Permission not requested yet'}</p></div><Switch label="Reminders" checked={notif.enabled && perm === 'granted'} onChange={toggle} disabled={nativeApp || perm === 'denied' || perm === 'unsupported'} /></div>
      <Field label="Daily reminder time (optional)">{(id) => <div className="flex gap-2"><Input id={id} type="time" className="w-40" value={notif.preferences.daily_time ?? ''} onChange={(e) => persist({ ...notif, preferences: { ...notif.preferences, daily_time: e.target.value || null } })} /></div>}</Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Quiet hours start">{(id) => <Input id={id} type="time" value={notif.preferences.quiet_start ?? ''} onChange={(e) => persist({ ...notif, preferences: { ...notif.preferences, quiet_start: e.target.value || null } })} />}</Field>
        <Field label="Quiet hours end">{(id) => <Input id={id} type="time" value={notif.preferences.quiet_end ?? ''} onChange={(e) => persist({ ...notif, preferences: { ...notif.preferences, quiet_end: e.target.value || null } })} />}</Field>
      </div>
      <div>
        <p className="mb-2 text-[13px] font-medium">Per-habit reminders</p>
        {habits.filter((h) => h.status === 'active').length === 0 ? <p className="text-sm text-muted">No active habits.</p> : (
          <ul className="divide-y divide-line/10">{habits.filter((h) => h.status === 'active').map((h) => { const t = latest(h.id)?.reminder_time; return <li key={h.id} className="flex items-center justify-between gap-3 py-2.5"><div className="min-w-0"><p className="truncate text-sm">{h.name}</p><p className="text-xs text-muted">{t ? formatTime(t, true) : 'No reminder time set'}</p></div><Switch label={`Reminder for ${h.name}`} checked={!!t && !muted.has(h.id)} disabled={!t} onChange={(v) => setMuted(h.id, v)} /></li>; })}</ul>
        )}
      </div>
      {prayerPreferences?.prayer_notifications && <div>
        <p className="mb-2 text-[13px] font-medium">Individual Salah reminders</p>
        <ul className="divide-y divide-line/10">{(['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as PrayerName[]).map(name => {
          const time = prayerTimeFor(prayerTimes, name);
          return <li key={name} className="flex items-center justify-between gap-3 py-2.5">
            <div className="min-w-0"><p className="text-sm">{name}</p><p className="text-xs text-muted">{time ? formatTime(time, true) : 'Prayer time unavailable'}</p></div>
            <Switch label={`Reminder for ${name}`} checked={!mutedPrayers.has(name)} onChange={on => setPrayerMuted(name, !on)} />
          </li>;
        })}</ul>
      </div>}
      <p className="text-xs text-muted">{nativeApp ? 'Native reminders are not yet available. Existing Web Push preferences and delivery remain available on the website.' : 'Background reminders use scheduled Web Push when supported and configured; otherwise browser reminders only run while MOMIN is open. Delivery depends on browser permission, device connectivity, and the configured scheduler.'}</p>
    </Panel>
  );
}

function Privacy() {
  const toast = useToast();
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [pwErr, setPwErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [mfaQr, setMfaQr] = useState<string | null>(null);
  const [mfaSecret, setMfaSecret] = useState<string | null>(null);
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const exportData = async () => {
    setBusy('export');
    try {
      const res = await fetch('/api/account/export');
      if (!res.ok) throw new Error();
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a'); a.href = url; a.download = 'momin-export.json'; a.click(); URL.revokeObjectURL(url);
    } catch { toast('error', 'Export failed. Please try again.'); }
    setBusy(null);
  };
  const changePw = async () => {
    const p = passwordSchema.safeParse(pw);
    if (!p.success) { setPwErr(p.error.issues[0].message); return; }
    if (pw !== pw2) { setPwErr('Passwords do not match'); return; }
    setPwErr(null); setBusy('pw');
    const { error } = await createClient().auth.updateUser({ password: pw });
    setBusy(null);
    if (error) { setPwErr('Could not update the password. Sign in again and retry.'); return; }
    setPw(''); setPw2(''); toast('ok', 'Password updated');
  };
  const others = async () => { setBusy('others'); const { error } = await createClient().auth.signOut({ scope: 'others' }); setBusy(null); error ? toast('error', 'Could not sign out other sessions.') : toast('ok', 'Signed out of other devices'); };
  const startMfa = async () => {
    setBusy('mfa');
    const sb = createClient();
    const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'MOMIN' });
    setBusy(null);
    if (error || !data) { toast('error', 'Could not start MFA setup.'); return; }
    setMfaFactorId(data.id);
    setMfaQr(data.totp.qr_code);
    setMfaSecret(data.totp.secret);
  };
  const verifyMfa = async () => {
    if (!mfaFactorId || !/^\d{6}$/.test(mfaCode)) { toast('error', 'Enter the 6-digit authenticator code.'); return; }
    setBusy('mfa');
    const sb = createClient();
    const challenge = await sb.auth.mfa.challenge({ factorId: mfaFactorId });
    if (challenge.error) { setBusy(null); toast('error', 'Could not start MFA verification.'); return; }
    const verified = await sb.auth.mfa.verify({ factorId: mfaFactorId, challengeId: challenge.data.id, code: mfaCode });
    setBusy(null);
    if (verified.error) { toast('error', 'The MFA code was not accepted.'); return; }
    setMfaQr(null); setMfaSecret(null); setMfaFactorId(null); setMfaCode('');
    toast('ok', 'MFA is enabled for this session.');
  };
  return (
    <div className="space-y-6">
      <Panel>
        <div><h2 className="font-sans text-base font-semibold">Your data</h2><p className="mt-1 text-sm text-muted">Your habits are private to your account and are never visible to other users.</p></div>
        <Button loading={busy === 'export'} onClick={exportData}>Export my data (JSON)</Button>
      </Panel>
      <Panel>
        <h2 className="font-sans text-base font-semibold">Password</h2>
        <Field label="New password" error={pwErr ?? undefined}>{(id, a) => <PasswordInput id={id} autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} {...a} />}</Field>
        <Field label="Confirm new password">{(id) => <PasswordInput id={id} autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />}</Field>
        <Button loading={busy === 'pw'} onClick={changePw} disabled={!pw}>Update password</Button>
      </Panel>
      <Panel>
        <h2 className="font-sans text-base font-semibold">Sessions</h2>
        <Button loading={busy === 'others'} onClick={others}>Sign out of other devices</Button>
        <p className="text-sm text-muted"><Link href="/privacy" className="underline underline-offset-4 hover:text-fg">Privacy policy</Link></p>
      </Panel>
      <Panel>
        <h2 className="font-sans text-base font-semibold">Multi-factor authentication</h2>
        <p className="text-sm text-muted">Required for administrator accounts. Use an authenticator app and keep recovery details secure.</p>
        {!mfaQr ? <Button loading={busy === 'mfa'} onClick={startMfa}>Set up authenticator MFA</Button> : <div className="space-y-3">{mfaQr ? <img src={mfaQr} alt="Authenticator QR code" className="h-48 w-48 rounded-md bg-white p-2" /> : null}<p className="break-all text-xs text-muted">Manual setup key: {mfaSecret}</p><Field label="6-digit code">{(id) => <Input id={id} inputMode="numeric" maxLength={6} value={mfaCode} onChange={(event) => setMfaCode(event.target.value.replace(/\D/g, '').slice(0, 6))} />}</Field><Button loading={busy === 'mfa'} onClick={verifyMfa}>Verify MFA</Button></div>}
      </Panel>
    </div>
  );
}

function Account() {
  const { profile } = useApp();
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const del = async () => {
    setBusy(true);
    const res = await fetch('/api/account/delete', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ confirm }) });
    if (!res.ok) { setBusy(false); toast('error', res.status === 429 ? 'Too many attempts. Try again later.' : 'Could not delete the account. Check the email address and try again.'); return; }
    await createClient().auth.signOut();
    router.replace('/'); router.refresh();
  };
  return (
    <>
      <Panel>
        <div><h2 className="font-sans text-base font-semibold">Delete account</h2><p className="mt-1 text-sm text-muted">Permanently deletes your account, habits and all records. This cannot be undone. Export your data first if you want a copy.</p></div>
        <Button variant="danger" onClick={() => setOpen(true)}>Delete account</Button>
      </Panel>
      <ConfirmDialog open={open} onClose={() => { setOpen(false); setConfirm(''); }} onConfirm={del} loading={busy} danger title="Delete account" confirmLabel="Delete permanently"
        message={<div className="space-y-3"><p>Type <span className="text-fg">{profile.email}</span> to confirm.</p><Input aria-label="Confirm email" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" /></div>} />
    </>
  );
}

export default function SettingsSection() {
  const { section } = useParams<{ section: string }>();
  if (!SECTIONS.some(([k]) => k === section)) notFound();
  const Body = { personal: Personal, appearance: Appearance, achievements: Achievements, notifications: Notifications, prayer: Prayer, datetime: DateTime, privacy: Privacy, account: Account }[section]!;
  return (
    <div className="animate-rise">
      <h1 className="serif mb-6 text-4xl sm:text-5xl">Settings</h1>
      <div className="grid min-w-0 grid-cols-1 gap-6 md:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="Settings" className="scroll-x -mx-4 flex min-w-0 gap-1 px-4 md:mx-0 md:flex-col md:px-0">
          {SECTIONS.map(([k, l]) => <Link key={k} href={`/settings/${k}`} aria-current={k === section ? 'page' : undefined} className={cn('shrink-0 whitespace-nowrap rounded-md px-3 py-2 text-sm', k === section ? 'bg-line/8 text-fg' : 'text-muted hover:text-fg')}>{l}</Link>)}
        </nav>
        <div className="min-w-0 max-w-xl"><Body /></div>
      </div>
    </div>
  );
}
