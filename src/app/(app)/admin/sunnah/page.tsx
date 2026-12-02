'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { saveSunnahCategory, saveSunnahEntry } from '@/app/actions';
import { useApp } from '@/components/data';
import { Button, EmptyState, Field, Input, Select, Textarea, useToast } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';
import type { SunnahCategory, SunnahEntry } from '@/lib/types';

type Editor={
  id?:string;category_id:string;title:string;slug:string;short_description:string;
  detailed_explanation:string;practice_guidance:string;arabic:string;english:string;
  source_book:string;hadith_number:string;reference:string;source_url:string;
  grading:string;scholarly_notes:string;status:'draft'|'review'|'published'|'archived';
};
const empty:Editor={category_id:'',title:'',slug:'',short_description:'',detailed_explanation:'',practice_guidance:'',arabic:'',english:'',source_book:'',hadith_number:'',reference:'',source_url:'',grading:'',scholarly_notes:'',status:'draft'};

export default function SunnahAdminPage(){
  const {profile}=useApp();
  const toast=useToast();
  const [categories,setCategories]=useState<SunnahCategory[]>([]);
  const [entries,setEntries]=useState<SunnahEntry[]>([]);
  const [editor,setEditor]=useState<Editor|null>(null);
  const [categoryName,setCategoryName]=useState('');
  const [categoryDescription,setCategoryDescription]=useState('');
  const [busy,setBusy]=useState(false);
  const load=async()=>{
    const sb=createClient();
    const [c,e]=await Promise.all([
      sb.from('sunnah_categories').select('*').order('position').order('name'),
      sb.from('sunnah_entries').select('*').order('updated_at',{ascending:false}),
    ]);
    if(c.error||e.error){toast('error','Could not load Sunnah editorial content.');return;}
    setCategories((c.data??[]) as SunnahCategory[]);
    setEntries((e.data??[]) as unknown as SunnahEntry[]);
  };
  useEffect(()=>{if(profile.role==='admin')load();},[profile.role]);
  if(profile.role!=='admin')return <EmptyState title="Not authorised"/>;
  const edit=(entry:SunnahEntry)=>{
    setEditor({
      id:entry.id,category_id:entry.category_id??'',title:entry.title,slug:entry.slug??'',
      short_description:entry.short_description,detailed_explanation:entry.detailed_explanation,
      practice_guidance:entry.practice_guidance,arabic:entry.arabic,english:entry.english,
      source_book:entry.source_book,hadith_number:entry.hadith_number??'',
      reference:entry.reference,source_url:entry.source_url??'',grading:entry.grading,
      scholarly_notes:entry.scholarly_notes??'',status:entry.status??'published',
    });
  };
  const save=async()=>{
    if(!editor)return;
    setBusy(true);const result=await saveSunnahEntry(editor);setBusy(false);
    if(!result.ok){toast('error',result.error);return;}
    toast('ok',editor.status==='published'?'Sunnah published':'Sunnah saved');
    setEditor(null);await load();
  };
  const addCategory=async()=>{
    setBusy(true);const result=await saveSunnahCategory({name:categoryName,description:categoryDescription});setBusy(false);
    if(!result.ok){toast('error',result.error);return;}
    setCategoryName('');setCategoryDescription('');await load();toast('ok','Category added');
  };
  const field=(key:keyof Editor,label:string,area=false)=>(
    <Field key={key} label={label}>{id=>area
      ?<Textarea id={id} value={String(editor?.[key]??'')} onChange={e=>setEditor(v=>v?{...v,[key]:e.target.value}:v)}/>
      :<Input id={id} value={String(editor?.[key]??'')} onChange={e=>setEditor(v=>v?{...v,[key]:e.target.value}:v)}/>}
    </Field>
  );
  return <div className="animate-rise space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="eyebrow">Editorial workspace</p><h1 className="serif mt-1 text-4xl">Sunnah Library</h1></div><Link href="/sunnah" className="text-sm text-accent-strong underline underline-offset-4">View library</Link></div>
    <section className="card space-y-3 p-5">
      <h2 className="serif text-2xl">Add a category</h2>
      <div className="grid gap-3 sm:grid-cols-2"><Field label="Category name">{id=><Input id={id} value={categoryName} onChange={e=>setCategoryName(e.target.value)}/>}</Field><Field label="Description">{id=><Input id={id} value={categoryDescription} onChange={e=>setCategoryDescription(e.target.value)}/>}</Field></div>
      <Button onClick={addCategory} loading={busy} disabled={!categoryName.trim()}>Add category</Button>
      <p className="text-xs text-muted">Categories are descriptive; they do not imply a ruling or authenticity grade.</p>
    </section>
    <section className="flex flex-wrap items-center justify-between gap-3"><h2 className="eyebrow">Entries · {entries.length}</h2><Button variant="primary" onClick={()=>setEditor({...empty,category_id:categories[0]?.id??''})}>New entry</Button></section>
    {entries.length===0?<EmptyState title="No entries yet"/>:<ul className="grid gap-3 md:grid-cols-2">{entries.map(entry=><li key={entry.id} className="card flex items-start justify-between gap-3 p-4"><div className="min-w-0"><p className="eyebrow">{entry.category} · {entry.status}</p><h3 className="mt-1 font-medium">{entry.title}</h3><p className="mt-1 text-xs text-muted">{entry.reference} · {entry.grading||'No grade entered'}</p></div><Button size="sm" onClick={()=>edit(entry)}>Edit</Button></li>)}</ul>}
    {editor&&<div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 p-3 sm:p-8">
      <section role="dialog" aria-modal="true" aria-label="Edit Sunnah content" className="mx-auto max-w-3xl space-y-4 rounded-lg border border-line/15 bg-surface p-5 sm:p-7">
        <div className="flex justify-between gap-3"><div><p className="eyebrow">Admin review</p><h2 className="serif text-3xl">{editor.id?'Edit entry':'New entry'}</h2></div><Button onClick={()=>setEditor(null)}>Close</Button></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category">{id=><Select id={id} value={editor.category_id} onChange={e=>setEditor({...editor,category_id:e.target.value})}>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</Select>}</Field>
          <Field label="Publication state">{id=><Select id={id} value={editor.status} onChange={e=>setEditor({...editor,status:e.target.value as Editor['status']})}><option value="draft">Draft</option><option value="review">Needs review</option><option value="published">Published</option><option value="archived">Archived</option></Select>}</Field>
          {field('title','Title')}{field('slug','Slug (optional)')}
          {field('short_description','Short description',true)}
          {field('detailed_explanation','Context and explanation',true)}
          {field('practice_guidance','Practical guidance',true)}
          {field('arabic','Arabic text (only from verified source)',true)}
          {field('english','Translation (retain attribution)',true)}
          {field('source_book','Source collection')}{field('hadith_number','Hadith number')}
          {field('reference','Reference label')}{field('source_url','Direct source URL')}
          {field('grading','Authenticity grading')}{field('scholarly_notes','Scholarly notes',true)}
        </div>
        <p className="text-xs text-muted">Publish only after checking the exact narration, reference, translation and grading against a reliable source. Unverified content should remain draft or review.</p>
        <div className="flex gap-2"><Button variant="primary" onClick={save} loading={busy}>Save entry</Button><Button onClick={()=>setEditor(null)}>Cancel</Button></div>
      </section>
    </div>}
  </div>;
}
