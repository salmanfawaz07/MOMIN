'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { saveHabit } from '@/app/actions';
import { useApp } from './data';
import { Button, Dialog, Field, Input, Select, Switch, Textarea, useToast } from './ui';
import { WEEKDAY_SHORT, weekdayOrder } from '@/lib/dates.ts';
import { HABIT_ICONS, HabitIcon } from '@/lib/icons';
import { habitSchema, type HabitInput } from '@/lib/schemas.ts';
import { sortVersions } from '@/lib/schedule.ts';
import { cn } from '@/lib/utils';

const num = { setValueAs: (v: unknown) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v)) };

export function HabitFormDialog({ habitId, open, onClose }: { habitId: string | null; open: boolean; onClose: () => void }) {
  const { habits, categories, versionsBy, profile, today, reload, latest } = useApp();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [newCat, setNewCat] = useState(false);
  const habit = habitId ? habits.find((h) => h.id === habitId) : undefined;

  const defaults = useMemo<HabitInput>(() => {
    if (habit) {
      const vs = sortVersions(versionsBy.get(habit.id) ?? []);
      const s = latest(habit.id) ?? vs[vs.length - 1];
      return { id: habit.id, name: habit.name, description: habit.description, category_id: habit.category_id, new_category: '', icon: habit.icon, prayer_key: habit.prayer_key, habit_type: habit.habit_type, target_value: habit.target_value, unit: habit.unit, increment: habit.increment, threshold: habit.threshold, recurrence_type: s?.recurrence_type ?? 'daily', selected_days: s?.selected_days ?? [], weekly_target: s?.weekly_target ?? null, interval_days: s?.interval_days ?? null, start_date: s?.start_date ?? today, end_date: s?.end_date ?? null, reminder_time: s?.reminder_time ?? null, active: habit.status === 'active' };
    }
    return { name: '', description: '', category_id: null, new_category: '', icon: null, prayer_key: null, habit_type: 'checkbox', target_value: null, unit: null, increment: 1, threshold: 100, recurrence_type: 'daily', selected_days: [], weekly_target: null, interval_days: null, start_date: today, end_date: null, reminder_time: null, active: true };
  }, [habit, versionsBy, today, latest]);

  const { register, handleSubmit, control, watch, reset, setValue, formState: { errors } } = useForm<HabitInput>({ resolver: zodResolver(habitSchema) as any, defaultValues: defaults });
  useEffect(() => { if (open) { reset(defaults); setNewCat(false); } }, [open, defaults, reset]);
  const type = watch('habit_type'), rec = watch('recurrence_type');

  const submit = async (v: HabitInput) => {
    setSaving(true);
    const r = await saveHabit({ ...v, new_category: newCat ? v.new_category : '', category_id: newCat ? null : v.category_id });
    setSaving(false);
    if (!r.ok) { toast('error', r.error); return; }
    await reload('habits');
    toast('ok', habitId ? 'Habit updated' : 'Habit created');
    onClose();
  };
  const err = (k: keyof HabitInput) => (errors[k]?.message as string | undefined);
  const archived = habit?.status === 'archived';

  return (
    <Dialog open={open} onClose={onClose} variant="panel" title={habitId ? 'Edit habit' : 'Add habit'}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={saving} onClick={handleSubmit(submit)}>Save</Button></>}>
      <form onSubmit={handleSubmit(submit)} noValidate className="space-y-5">
        <Field label="Habit name" error={err('name')}>{(id, a) => <Input id={id} maxLength={80} data-autofocus {...a} {...register('name')} />}</Field>
        <Field label="Description" error={err('description')}>{(id, a) => <Textarea id={id} {...a} {...register('description')} />}</Field>
        {watch('prayer_key') && <p className="text-xs text-muted">Prayer association: {watch('prayer_key')}. This link is kept when you customise the habit.</p>}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Category" error={err('category_id') ?? err('new_category')}>
            {(id) => newCat
              ? <div className="flex gap-1.5"><Input id={id} maxLength={40} placeholder="Name" {...register('new_category')} /><Button size="sm" className="h-10" onClick={() => { setNewCat(false); setValue('new_category', ''); }}>Cancel</Button></div>
              : <Select id={id} value={watch('category_id') ?? ''} onChange={(e) => e.target.value === '__new' ? setNewCat(true) : setValue('category_id', e.target.value || null)}><option value="">None</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}<option value="__new">New category…</option></Select>}
          </Field>
          <Field label="Habit type">{(id) => <Select id={id} {...register('habit_type')}><option value="checkbox">Checkbox</option><option value="numeric">Numeric</option><option value="duration">Duration</option></Select>}</Field>
        </div>

        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium">Icon</legend>
          <Controller control={control} name="icon" render={({ field }) => (
            <div className="grid grid-cols-8 gap-1.5" role="radiogroup" aria-label="Icon">
              <button type="button" role="radio" aria-checked={!field.value} onClick={() => field.onChange(null)} className={cn('flex h-9 items-center justify-center rounded-md border text-[10px] text-muted', !field.value ? 'border-accent-strong text-accent-strong' : 'border-line/10 hover:bg-line/5')}>None</button>
              {Object.keys(HABIT_ICONS).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={field.value === k} aria-label={k} onClick={() => field.onChange(k)} className={cn('flex h-9 items-center justify-center rounded-md border', field.value === k ? 'border-accent-strong text-accent-strong' : 'border-line/10 text-muted hover:bg-line/5 hover:text-fg')}><HabitIcon name={k} className="h-4 w-4" /></button>
              ))}
            </div>
          )} />
        </fieldset>

        {type !== 'checkbox' && (
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-line/10 p-3.5">
            <Field label={type === 'duration' ? 'Target (minutes)' : 'Target value'} error={err('target_value')}>{(id, a) => <Input id={id} type="number" inputMode="decimal" min={0} step="any" {...a} {...register('target_value', num)} />}</Field>
            {type === 'numeric' && <Field label="Unit" error={err('unit')}>{(id, a) => <Input id={id} maxLength={20} {...a} {...register('unit')} />}</Field>}
            {type === 'numeric' && <Field label="Increment" error={err('increment')}>{(id, a) => <Input id={id} type="number" inputMode="decimal" min={0} step="any" {...a} {...register('increment', { valueAsNumber: true })} />}</Field>}
            <Field label="Completion threshold (%)" error={err('threshold')} hint="Share of the target that counts as complete">{(id, a) => <Input id={id} type="number" min={1} max={100} {...a} {...register('threshold', { valueAsNumber: true })} />}</Field>
          </div>
        )}

        <div className="space-y-3 rounded-lg border border-line/10 p-3.5">
          <Field label="Schedule">{(id) => <Select id={id} {...register('recurrence_type')}><option value="daily">Every day</option><option value="weekdays">Selected weekdays</option><option value="weekly_target">Weekly target</option><option value="custom">Custom recurrence</option></Select>}</Field>
          {rec === 'weekdays' && (
            <Controller control={control} name="selected_days" render={({ field }) => (
              <div>
                <div className="flex gap-1" role="group" aria-label="Selected weekdays">
                  {weekdayOrder(profile.week_start).map((d) => { const on = (field.value ?? []).includes(d); return <button key={d} type="button" aria-pressed={on} onClick={() => field.onChange(on ? (field.value ?? []).filter((x: number) => x !== d) : [...(field.value ?? []), d])} className={cn('h-9 flex-1 rounded-md border text-xs', on ? 'border-accent-strong bg-accent text-accent-ink' : 'border-line/15 text-muted hover:bg-line/5')}>{WEEKDAY_SHORT[d]}</button>; })}
                </div>
                {err('selected_days') && <p role="alert" className="mt-1.5 text-xs text-danger">{err('selected_days')}</p>}
              </div>
            )} />
          )}
          {rec === 'weekly_target' && <Field label="Times per week" error={err('weekly_target')}>{(id, a) => <Select id={id} {...a} {...register('weekly_target', num)}><option value="">Select…</option>{[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n}</option>)}</Select>}</Field>}
          {rec === 'custom' && <Field label="Repeat every (days)" error={err('interval_days')} hint="Counted from the start date">{(id, a) => <Input id={id} type="number" min={2} max={365} {...a} {...register('interval_days', num)} />}</Field>}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start date" error={err('start_date')}>{(id, a) => <Input id={id} type="date" {...a} {...register('start_date')} />}</Field>
            <Field label="End date (optional)" error={err('end_date')}>{(id, a) => <Input id={id} type="date" {...a} {...register('end_date', { setValueAs: (v) => v || null })} />}</Field>
          </div>
          {habitId && <p className="text-xs text-muted">Schedule changes apply from today. Earlier records are not changed.</p>}
        </div>

        <Field label="Reminder (optional)" error={err('reminder_time')}>{(id, a) => <Input id={id} type="time" {...a} {...register('reminder_time', { setValueAs: (v) => v || null })} />}</Field>
        <Controller control={control} name="active" render={({ field }) => (
          <div className="flex items-center justify-between rounded-lg border border-line/10 px-3.5 py-3">
            <span className="text-sm">Active</span>
            <Switch label="Active" checked={!!field.value && !archived} disabled={archived} onChange={field.onChange} />
          </div>
        )} />
      </form>
    </Dialog>
  );
}
