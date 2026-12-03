'use client';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { completeOnboarding } from '@/app/actions';
import { PrayerLocationEditor } from './prayer-location-editor';
import { Wordmark } from './brand';
import { Button, Field, Input, Segmented, Select } from './ui';
import { todayIn } from '@/lib/dates.ts';
import { cn } from '@/lib/utils';

const STEPS = ['Display name', 'Timezone', 'Prayer location', 'Week starts', 'First habit', 'Appearance'];
export function Onboarding({ initialName, initialStep = 0 }: { initialName: string; initialStep?: number }) {
  const router = useRouter();
  const detected = useMemo(() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } }, []);
  const zones = useMemo(() => { try { const z = (Intl as any).supportedValuesOf('timeZone') as string[]; return z.includes(detected) ? z : [detected, ...z]; } catch { return [detected]; } }, [detected]);
  const [step, setStep] = useState(initialStep);
  const [name, setName] = useState(initialName);
  const [tz, setTz] = useState(detected);
  const [hasPrayerLocation, setHasPrayerLocation] = useState(false);
  const [weekStart, setWeekStart] = useState<0 | 1 | 6>(1);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [hName, setHName] = useState('');
  const [hType, setHType] = useState<'checkbox' | 'numeric' | 'duration'>('checkbox');
  const [hTarget, setHTarget] = useState('');
  const [hUnit, setHUnit] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const last = step === STEPS.length - 1;

  const finish = async (skipHabit = false) => {
    setBusy(true); setError(null);
    const habit = !skipHabit && hName.trim() ? { name: hName.trim(), habit_type: hType, target_value: hType === 'checkbox' ? null : Number(hTarget) || null, unit: hType === 'numeric' ? hUnit : null, recurrence_type: 'daily', start_date: todayIn(tz), active: true } : undefined;
    const r = await completeOnboarding({ display_name: name.trim() || undefined, timezone: tz, week_start: weekStart, theme, habit });
    if (!r.ok) { setError(r.error); setBusy(false); return; }
    router.replace('/home'); router.refresh();
  };
  const pick = (t: 'dark' | 'light') => { setTheme(t); document.documentElement.dataset.theme = t; try { localStorage.setItem('momin-theme', t); } catch { /* ignore */ } };
  const next = () => {
    setError(null);
    if (step === 2 && !hasPrayerLocation) { setError('Choose a location to continue.'); return; }
    if (step === 4 && hName.trim() && hType !== 'checkbox' && !(Number(hTarget) > 0)) { setError('Enter a target greater than 0, or leave the name empty to skip.'); return; }
    last ? finish() : setStep(step + 1);
  };

  return (
    <div className="flex min-h-[100dvh] flex-col" style={{ background: 'radial-gradient(900px 600px at 85% 0%, rgb(var(--line) / .04), transparent 60%), rgb(var(--bg))' }}>
      <header className="safe-t px-6 py-6 sm:px-12"><Wordmark href="/onboarding" /></header>
      <main className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="card w-full max-w-md animate-rise p-7 shadow-soft">
          <div className="mb-6 flex items-center gap-1.5" aria-label={`Step ${step + 1} of ${STEPS.length}`}>
            {STEPS.map((s, i) => <span key={s} className={cn('h-[2px] flex-1 rounded', i <= step ? 'bg-accent-strong' : 'bg-line/15')} />)}
          </div>
          <p className="eyebrow mb-1">{step + 1} / {STEPS.length}</p>
          <h1 className="serif mb-6 text-3xl">{STEPS[step]}</h1>
          <div className="min-h-[150px] space-y-4">
            {step === 0 && <Field label="Display name">{(id, a) => <Input id={id} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoComplete="name" data-autofocus {...a} />}</Field>}
            {step === 1 && <Field label="Timezone" hint="Used to decide what “today” means for your habits.">{(id) => <Select id={id} value={tz} onChange={(e) => setTz(e.target.value)}>{zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}</Select>}</Field>}
            {step === 2 && <><p className="text-sm text-muted">Choose a place name or use your current location so MOMIN can show local prayer times. You can change this later in Profile.</p><PrayerLocationEditor onSaved={() => setHasPrayerLocation(true)} /></>}
            {step === 3 && <Segmented label="Week starts on" value={weekStart} onChange={setWeekStart} options={[{ value: 1, label: 'Monday' }, { value: 0, label: 'Sunday' }, { value: 6, label: 'Saturday' }]} />}
            {step === 4 && (
              <>
                <Field label="Habit name">{(id) => <Input id={id} value={hName} maxLength={80} onChange={(e) => setHName(e.target.value)} />}</Field>
                <Field label="Type">{(id) => <Select id={id} value={hType} onChange={(e) => setHType(e.target.value as typeof hType)}><option value="checkbox">Checkbox</option><option value="numeric">Numeric</option><option value="duration">Duration</option></Select>}</Field>
                {hType !== 'checkbox' && (
                  <div className="grid grid-cols-2 gap-3">
                    <Field label={hType === 'duration' ? 'Target (minutes)' : 'Target'}>{(id) => <Input id={id} inputMode="decimal" value={hTarget} onChange={(e) => setHTarget(e.target.value)} />}</Field>
                    {hType === 'numeric' && <Field label="Unit">{(id) => <Input id={id} value={hUnit} maxLength={20} onChange={(e) => setHUnit(e.target.value)} />}</Field>}
                  </div>
                )}
              </>
            )}
            {step === 5 && <Segmented label="Appearance" value={theme} onChange={pick} options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }]} />}
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          </div>
          <div className="mt-7 flex items-center justify-between">
            <Button variant="ghost" onClick={() => setStep(step - 1)} disabled={step === 0 || busy}>Back</Button>
            <div className="flex gap-2">
              {step !== 0 && step !== 2 && <Button variant="ghost" disabled={busy} onClick={() => (last ? finish() : step === 4 ? (setHName(''), setStep(5)) : setStep(step + 1))}>Skip</Button>}
              <Button variant="primary" loading={busy} onClick={next}>{last ? 'Finish' : 'Next'}</Button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
