'use client';
import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { deleteGoal, saveGoal } from '@/app/actions';
import { createClient } from '@/lib/supabase/client';
import type { Goal } from '@/lib/types';
import type { GoalInput } from '@/lib/schemas';
import { Button, ConfirmDialog, EmptyState, Field, Input, ProgressRing, Select, Segmented, Textarea, useToast } from './ui';

export function Goals() {
  const toast = useToast();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [open, setOpen] = useState(false);
  const [remove, setRemove] = useState<Goal|null>(null);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<GoalInput>({
    title:'', description:'', duration:'weekly', target_value:1, unit:'',
    start_date:new Date().toISOString().slice(0,10), deadline:new Date().toISOString().slice(0,10),
    status:'active', current_value:0, linked_habit_id:null,
  });
  const reload = async () => {
    const { data, error } = await createClient().from('goals').select('*').order('created_at');
    if (!error) setGoals((data ?? []).map((g:any) => ({...g,target_value:Number(g.target_value),current_value:Number(g.current_value)})));
  };
  useEffect(() => { reload(); }, []);
  const submit = async () => {
    setBusy(true);
    const r = await saveGoal(draft); setBusy(false);
    if (!r.ok) toast('error', r.error);
    else { setOpen(false); await reload(); toast('ok','Goal saved'); }
  };
  const confirmDelete = async () => {
    if (!remove) return;
    setBusy(true); const r = await deleteGoal(remove.id); setBusy(false);
    if (!r.ok) toast('error',r.error);
    else { setRemove(null); await reload(); toast('ok','Goal deleted'); }
  };
  return (
    <div className="space-y-5">
      <div className="flex justify-end"><Button variant="primary" onClick={() => setOpen(true)}><Plus className="h-4 w-4"/>New goal</Button></div>
      {goals.length === 0 ? <EmptyState title="No goals yet" /> : (
        <ul className="grid gap-4 md:grid-cols-2">
          {goals.map((g) => {
            const ratio = g.target_value ? Math.min(1,g.current_value/g.target_value) : 0;
            return <li key={g.id} className="card flex gap-5 p-5">
              <ProgressRing value={ratio} size={82} stroke={6}><span className="serif text-xl">{Math.round(ratio*100)}%</span></ProgressRing>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2"><div><p className="eyebrow">{g.duration} goal</p><h2 className="mt-1 font-semibold">{g.title}</h2></div><button onClick={() => setRemove(g)} className="p-2 text-muted hover:text-danger" aria-label={`Delete ${g.title}`}><Trash2 className="h-4 w-4"/></button></div>
                {g.description && <p className="mt-2 line-clamp-2 text-sm text-muted">{g.description}</p>}
                <p className="mt-3 text-sm">{g.current_value} / {g.target_value}{g.unit ? ` ${g.unit}` : ''}</p>
                <p className="mt-1 text-xs text-muted">Due {g.deadline}</p>
              </div>
            </li>;
          })}
        </ul>
      )}
      {open && <div className="card space-y-4 p-5">
        <h2 className="serif text-2xl">Create goal</h2>
        <Field label="Title">{(id) => <Input id={id} value={draft.title} onChange={(e) => setDraft({...draft,title:e.target.value})}/>}</Field>
        <Field label="Description">{(id) => <Textarea id={id} value={draft.description} onChange={(e) => setDraft({...draft,description:e.target.value})}/>}</Field>
        <Segmented label="Duration" value={draft.duration} onChange={(duration) => setDraft({...draft,duration})} options={[{value:'weekly',label:'Weekly'},{value:'monthly',label:'Monthly'},{value:'yearly',label:'Yearly'}]} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Target">{(id) => <Input id={id} type="number" value={draft.target_value} onChange={(e) => setDraft({...draft,target_value:Number(e.target.value)})}/>}</Field>
          <Field label="Unit">{(id) => <Input id={id} value={draft.unit} onChange={(e) => setDraft({...draft,unit:e.target.value})}/>}</Field>
          <Field label="Start date">{(id) => <Input id={id} type="date" value={draft.start_date} onChange={(e) => setDraft({...draft,start_date:e.target.value})}/>}</Field>
          <Field label="Deadline">{(id) => <Input id={id} type="date" value={draft.deadline} onChange={(e) => setDraft({...draft,deadline:e.target.value})}/>}</Field>
        </div>
        <div className="flex gap-2"><Button variant="primary" loading={busy} onClick={submit}>Save goal</Button><Button onClick={() => setOpen(false)}>Cancel</Button></div>
      </div>}
      <ConfirmDialog open={!!remove} onClose={() => setRemove(null)} onConfirm={confirmDelete} loading={busy} danger title="Delete goal" confirmLabel="Delete" message={`Delete ${remove?.title ?? 'this goal'}?`} />
    </div>
  );
}
