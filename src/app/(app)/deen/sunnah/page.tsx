'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Bookmark, CheckCircle2, Compass, Search, Sparkles } from 'lucide-react';
import { recordSunnahView, setSunnahBookmark } from '@/app/actions';
import { useApp } from '@/components/data';
import { createClient } from '@/lib/supabase/client';
import type { SunnahCategory, SunnahEntry } from '@/lib/types';
import { Button, Dialog, EmptyState, Input, Segmented, useToast } from '@/components/ui';

type Filter='all'|'bookmarked'|'practicing'|'recent';
type BookmarkRow={sunnah_id:string;practicing:boolean};

export default function SunnahPage() {
  const { profile,today }=useApp();
  const toast=useToast();
  const [entries,setEntries]=useState<SunnahEntry[]>([]);
  const [categories,setCategories]=useState<SunnahCategory[]>([]);
  const [bookmarks,setBookmarks]=useState<BookmarkRow[]>([]);
  const [recent,setRecent]=useState<string[]>([]);
  const [daily,setDaily]=useState<SunnahEntry|null>(null);
  const [category,setCategory]=useState<string|null>(null);
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState<Filter>('all');
  const [opened,setOpened]=useState<SunnahEntry|null>(null);
  const bookmarkIds=useMemo(()=>new Set(bookmarks.map(b=>b.sunnah_id)),[bookmarks]);
  const practicingIds=useMemo(()=>new Set(bookmarks.filter(b=>b.practicing).map(b=>b.sunnah_id)),[bookmarks]);

  const load=async()=>{
    const sb=createClient();
    const [entryResult,categoryResult,bookmarkResult,viewResult,dailyResult]=await Promise.all([
      sb.from('sunnah_entries').select('*').eq('published',true).order('title'),
      sb.from('sunnah_categories').select('id,slug,name,description,position').eq('published',true).order('position'),
      sb.from('user_sunnah_bookmarks').select('sunnah_id,practicing'),
      sb.from('user_sunnah_views').select('sunnah_id,viewed_at').order('viewed_at',{ascending:false}).limit(30),
      sb.from('daily_sunnahs').select('sunnah_id,sunnah_entries(*)').eq('local_date',today).maybeSingle(),
    ]);
    const error=entryResult.error||categoryResult.error||bookmarkResult.error||viewResult.error||dailyResult.error;
    if(error){console.error(error);toast('error','Could not load the Sunnah library.');return;}
    const all=(entryResult.data??[]) as unknown as SunnahEntry[];
    setEntries(all);setCategories(categoryResult.data??[]);
    setBookmarks((bookmarkResult.data??[]) as BookmarkRow[]);
    setRecent((viewResult.data??[]).map((v:any)=>v.sunnah_id));
    if(dailyResult.data?.sunnah_entries)setDaily(dailyResult.data.sunnah_entries as unknown as SunnahEntry);
    else if(all.length){
      const entry=all[Math.floor(new Date(`${today}T00:00:00Z`).getTime()/86400000)%all.length];
      const {error:saveError}=await sb.from('daily_sunnahs').upsert({user_id:profile.id,local_date:today,sunnah_id:entry.id},{onConflict:'user_id,local_date'});
      if(saveError){toast('error','Could not save your Sunnah of the Day.');return;}
      setDaily(entry);
    }
  };
  useEffect(()=>{load();},[today,profile.id]);

  const filtered=useMemo(()=>entries.filter(entry=>{
    if(category&&entry.category_id!==category)return false;
    if(filter==='bookmarked'&&!bookmarkIds.has(entry.id))return false;
    if(filter==='practicing'&&!practicingIds.has(entry.id))return false;
    if(filter==='recent'&&!recent.includes(entry.id))return false;
    const text=`${entry.title} ${entry.short_description} ${entry.category} ${entry.reference} ${entry.source_book}`.toLowerCase();
    return !query.trim()||text.includes(query.trim().toLowerCase());
  }),[entries,category,filter,bookmarkIds,practicingIds,recent,query]);

  const openEntry=async(entry:SunnahEntry)=>{
    setOpened(entry);
    const result=await recordSunnahView(entry.id);
    if(!result.ok){toast('error',result.error);return;}
    setRecent(current=>[entry.id,...current.filter(id=>id!==entry.id)].slice(0,30));
  };
  const chooseDailyAgain=()=>{
    if(!entries.length)return;
    const options=entries.filter(entry=>entry.id!==daily?.id);
    if(options.length)void openEntry(options[Math.floor(Math.random()*options.length)]);
  };
  const toggleBookmark=async(entry:SunnahEntry)=>{
    const existing=bookmarks.find(b=>b.sunnah_id===entry.id);
    const result=await setSunnahBookmark(entry.id,!existing,existing?.practicing??false);
    if(!result.ok){toast('error',result.error);return;}
    setBookmarks(rows=>existing?rows.filter(b=>b.sunnah_id!==entry.id):[...rows,{sunnah_id:entry.id,practicing:false}]);
  };
  const togglePractice=async(entry:SunnahEntry)=>{
    const existing=bookmarks.find(b=>b.sunnah_id===entry.id);
    const practicing=!existing?.practicing;
    const result=await setSunnahBookmark(entry.id,true,practicing);
    if(!result.ok){toast('error',result.error);return;}
    setBookmarks(rows=>[...rows.filter(b=>b.sunnah_id!==entry.id),{sunnah_id:entry.id,practicing}]);
  };

  return <div className="animate-rise space-y-7">
    <header className="space-y-2">
      <p className="eyebrow">A source-attributed library</p>
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="serif text-4xl sm:text-5xl">Sunnah</h1><p className="mt-2 max-w-2xl text-sm text-muted">Read prophetic guidance across everyday life, with sources and context for every published entry.</p></div></div>
    </header>

    {entries.length === 0 ? (
      <EmptyState title="No Sunnah entries yet">
        This library is empty for now. New entries will appear after they are added and published.
      </EmptyState>
    ) : <>
    {daily&&<section className="card border-accent-strong/20 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="eyebrow flex items-center gap-2"><Sparkles className="h-3.5 w-3.5"/>Sunnah of the Day</p><h2 className="serif mt-2 text-2xl">{daily.title}</h2><p className="mt-1 text-sm text-muted">{daily.short_description}</p><p className="mt-3 text-xs text-muted">{daily.source_book} · {daily.reference}{daily.grading&&` · ${daily.grading}`}</p></div>
        <div className="flex gap-2"><Button onClick={()=>openEntry(daily)}>Read more</Button><Button aria-label="Discover another Sunnah" onClick={chooseDailyAgain}><Compass className="h-4 w-4"/>Discover</Button></div>
      </div>
    </section>}

    <section aria-label="Sunnah categories">
      <div className="mb-3 flex items-center justify-between"><h2 className="eyebrow">Browse categories</h2>{category&&<Button size="sm" onClick={()=>setCategory(null)}>All categories</Button>}</div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {categories.map(c=><button key={c.id} onClick={()=>setCategory(category===c.id?null:c.id)} className={`rounded-md border p-3 text-left transition ${category===c.id?'border-accent-strong/40 bg-accent-strong/10':'border-line/10 hover:bg-line/5'}`}>
          <span className="block text-sm font-medium">{c.name}</span><span className="mt-1 block text-xs text-muted">{entries.filter(e=>e.category_id===c.id).length} entries</span>
        </button>)}
      </div>
    </section>

    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-muted"/><Input className="pl-9" aria-label="Search Sunnah library" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search title, source, or category"/></div>
        <Segmented label="Sunnah filter" value={filter} onChange={setFilter} options={[{value:'all',label:'All'},{value:'bookmarked',label:'Bookmarked'},{value:'practicing',label:'Practicing'},{value:'recent',label:'Recently viewed'}]}/>
      </div>
      <div className="flex items-center justify-between"><h2 className="eyebrow">{category?categories.find(c=>c.id===category)?.name:'Library entries'}</h2><span className="text-xs text-muted">{filtered.length} shown</span></div>
      {filtered.length===0?<EmptyState title={filter==='bookmarked'?'No bookmarked Sunnahs':filter==='practicing'?'No Sunnahs marked as practicing':filter==='recent'?'No recently viewed Sunnahs':'No entries in this selection yet'}>{filter==='all'?'This category will fill as entries are reviewed and published.':'Try another filter or browse all entries.'}</EmptyState>:
        <ul className="space-y-3">
          {filtered.map(entry=><li key={entry.id} className="card min-w-0 p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <details className="min-w-0 flex-1">
                <summary className="cursor-pointer list-none rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-strong">
                  <h3 className="serif text-xl sm:text-2xl">{entry.title}</h3>
                  <p className="mt-1 text-sm leading-6 text-muted">{entry.short_description}</p>
                  <span className="mt-2 inline-block text-xs font-medium text-accent-strong">Show details</span>
                </summary>
                <div className="mt-4 space-y-4 border-t border-line/10 pt-4">
                  <p className="eyebrow">{entry.category}</p>
                  {entry.detailed_explanation && <section><h4 className="eyebrow">Context</h4><p className="mt-2 text-sm leading-6">{entry.detailed_explanation}</p></section>}
                  {entry.arabic && <section><h4 className="eyebrow">Arabic</h4><p dir="rtl" lang="ar" className="arabic-text mt-2 text-right text-2xl leading-10">{entry.arabic}</p></section>}
                  {entry.english && <section><h4 className="eyebrow">Translation</h4><p className="mt-2 text-sm leading-6">{entry.english}</p></section>}
                  {entry.practice_guidance && <section><h4 className="eyebrow">Putting it into practice</h4><p className="mt-2 text-sm leading-6">{entry.practice_guidance}</p></section>}
                  <section className="border-t border-line/10 pt-4">
                    <h4 className="eyebrow">Source and grading</h4>
                    <p className="mt-2 text-xs text-muted">{entry.source_book} · {entry.hadith_number||entry.reference}{entry.grading?` · ${entry.grading}`:''}</p>
                    {entry.scholarly_notes&&<p className="mt-2 text-sm text-muted">{entry.scholarly_notes}</p>}
                    {entry.source_url&&<a className="mt-2 inline-block text-xs text-accent-strong underline underline-offset-2" href={entry.source_url} target="_blank" rel="noreferrer">Check source reference</a>}
                  </section>
                  <Link href={`/deen/sunnah/${entry.slug||entry.id}`} className="inline-flex h-10 items-center rounded-md bg-accent-strong px-4 text-sm font-medium text-accent-ink">Open full entry</Link>
                </div>
              </details>
              <Button aria-label={`${bookmarkIds.has(entry.id)?'Remove':'Add'} bookmark for ${entry.title}`} onClick={()=>toggleBookmark(entry)}><Bookmark className={`h-4 w-4 ${bookmarkIds.has(entry.id)?'fill-current':''}`}/>{bookmarkIds.has(entry.id)?'Bookmarked':'Bookmark'}</Button>
            </div>
          </li>)}
        </ul>}
    </section>
    </>}

    <Dialog open={!!opened} onClose={()=>setOpened(null)} title={opened?.title??'Sunnah entry'} variant="panel" footer={opened&&<><Button onClick={()=>toggleBookmark(opened)}><Bookmark className={`h-4 w-4 ${bookmarkIds.has(opened.id)?'fill-current':''}`}/>{bookmarkIds.has(opened.id)?'Remove bookmark':'Bookmark'}</Button><Button onClick={()=>togglePractice(opened)}><CheckCircle2 className="h-4 w-4"/>{practicingIds.has(opened.id)?'Practicing':'Mark practicing'}</Button></>}>
      {opened&&<article className="space-y-5">
        <p className="eyebrow">{opened.category}</p><p className="text-sm leading-7 text-muted">{opened.short_description}</p>
        <section><h3 className="eyebrow">Context</h3><p className="mt-2 text-sm leading-7">{opened.detailed_explanation}</p></section>
        {opened.arabic&&<section><h3 className="eyebrow">Arabic</h3><p dir="rtl" lang="ar" className="arabic-text mt-2 text-right text-2xl leading-10">{opened.arabic}</p></section>}
        {opened.english&&<section><h3 className="eyebrow">Translation</h3><p className="mt-2 text-sm leading-7">{opened.english}</p></section>}
        <section><h3 className="eyebrow">Putting it into practice</h3><p className="mt-2 text-sm leading-7">{opened.practice_guidance}</p></section>
        <section className="border-t border-line/10 pt-4"><h3 className="eyebrow">Source and grading</h3><p className="mt-2 text-sm">{opened.source_book} · {opened.hadith_number||opened.reference} · {opened.grading||'Grading not supplied'}</p>{opened.scholarly_notes&&<p className="mt-2 text-sm text-muted">{opened.scholarly_notes}</p>}{opened.source_url&&<a className="mt-2 inline-block text-xs text-accent-strong underline underline-offset-2" href={opened.source_url} target="_blank" rel="noreferrer">Check source reference</a>}</section>
      </article>}
    </Dialog>
  </div>;
}
