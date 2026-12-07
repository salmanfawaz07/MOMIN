'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { RefreshCw } from 'lucide-react';
import { importHabitTemplate } from '@/app/actions';
import { createClient } from '@/lib/supabase/client';
import type { Hadith, QuranVerse } from '@/lib/types';
import { formatTime, minutesNowIn } from '@/lib/dates.ts';
import { useApp } from './data';
import { ManuscriptContentFrame } from './islamic-design';
import { Button, useToast } from './ui';

type TemplateHabit = { name:string; description?:string; type:'checkbox'|'numeric'|'duration'; target?:number; unit?:string; category?:string; icon?:string; prayer_key?:'Fajr'|'Dhuhr'|'Asr'|'Maghrib'|'Isha'; reminder_enabled?:boolean };
type HabitTemplate = { id:string; key:string; name:string; description:string; habits:TemplateHabit[] };

export function IslamicDashboard({showTemplates}:{showTemplates:boolean}) {
  const { profile,today,now,habits,reload,prayerPreferences,prayerPreferencesLoading,prayerTimes,prayerTimesLoading,prayerTimesError,prayerTimezone } = useApp();
  const toast=useToast();
  const [hadith,setHadith]=useState<Hadith|null>(null);
  const [exploredHadith,setExploredHadith]=useState<Hadith|null>(null);
  const [ayah,setAyah]=useState<QuranVerse|null>(null);
  const [ayahError,setAyahError]=useState<string|null>(null);
  const [templates,setTemplates]=useState<HabitTemplate[]>([]);
  const [templateOpen,setTemplateOpen]=useState(false);
  const [selectedTemplate,setSelectedTemplate]=useState<string|null>(null);
  const [selectedHabits,setSelectedHabits]=useState<string[]>([]);

  const loadHadith=async(random=false)=>{
    const sb=createClient();
    if(random){
      const {data,error}=await sb.from('hadiths').select('*');
      if(error){toast('error','Could not load another Hadith.');return;}
      if(data?.length)setExploredHadith(data[Math.floor(Math.random()*data.length)] as unknown as Hadith);
      return;
    }
    const {data,error}=await sb.from('daily_hadiths').select('hadith_id,hadiths(*)').eq('local_date',today).maybeSingle();
    if(error){toast('error','Could not load the Hadith of the Day.');return;}
    if(data?.hadiths){setHadith(data.hadiths as unknown as Hadith);return;}
    const {data:all,error:allError}=await sb.from('hadiths').select('*');
    if(allError){toast('error','Could not load the Hadith collection.');return;}
    if(!all?.length)return;
    const selected=all[Math.floor(Math.random()*all.length)] as unknown as Hadith;
    const {error:saveError}=await sb.from('daily_hadiths').upsert({user_id:profile.id,local_date:today,hadith_id:selected.id},{onConflict:'user_id,local_date'});
    if(saveError){toast('error','Could not save your daily Hadith selection.');return;}
    setHadith(selected);
  };
  useEffect(()=>{loadHadith();},[today,profile.id]);

  useEffect(()=>{
    (async()=>{
      const sb=createClient();
      const {data,error}=await sb.from('daily_ayahs').select('verse_id,quran_verses(*)').eq('local_date',today).maybeSingle();
      const reportAyahError=(cause:{code?:string;message:string},action:string)=>{
        const missingTable=cause.code==='42P01'||cause.code==='PGRST205';
        const message=missingTable
          ?`Qur’an tables are missing. Apply supabase/migrations/0008_quran_sunnah_profile.sql in Supabase, then reload. ${cause.message}`
          :`Could not ${action}: ${cause.message}`;
        setAyahError(message);toast('error',message);
      };
      if(error){reportAyahError(error,'load the Ayah of the Day');return;}
      if(data?.quran_verses){setAyah(data.quran_verses as unknown as QuranVerse);setAyahError(null);return;}
      const {data:all,error:allError}=await sb.from('quran_verses').select('*').order('id');
      if(allError){reportAyahError(allError,'load the Quran verse collection');return;}
      if(!all?.length)return;
      const selected=all[(Number(today.slice(8))-1)%all.length] as unknown as QuranVerse;
      const {error:saveError}=await sb.from('daily_ayahs').upsert({user_id:profile.id,local_date:today,verse_id:selected.id},{onConflict:'user_id,local_date'});
      if(saveError){reportAyahError(saveError,'save the daily Ayah selection');return;}
      setAyah(selected);setAyahError(null);
    })();
  },[today,profile.id]);

  useEffect(()=>{
    if(!showTemplates)return;
    createClient().from('habit_templates').select('*').eq('published',true).then(({data,error})=>{
      if(error){toast('error','Could not load routine templates.');return;}
      setTemplates((data??[]) as HabitTemplate[]);
    });
  },[showTemplates]);

  const prayerList=useMemo(()=>prayerTimes?Object.entries(prayerTimes).map(([name,time])=>({name,time})):[],[prayerTimes]);
  const next=useMemo(()=>{
    if(!prayerTimes)return null;
    const mins=minutesNowIn(prayerTimezone,now);
    return prayerList.find(p=>{const [h,m]=p.time.split(':').map(Number);return h*60+m>=mins})??prayerList[0];
  },[prayerTimes,prayerList,now,prayerTimezone]);
  const countdown=useMemo(()=>{
    if(!next)return '';
    const [h,m]=next.time.split(':').map(Number);
    let diff=h*60+m-minutesNowIn(prayerTimezone,now);
    if(diff<0)diff+=1440;
    return `${Math.floor(diff/60)}h ${diff%60}m`;
  },[next,now,prayerTimezone]);

  const importTemplate=async(template:HabitTemplate)=>{
    if(!profile.onboarded){
      toast('error','Complete your profile and save a location before selecting habits.');
      return;
    }
    if(!prayerPreferences||prayerPreferences.latitude==null||prayerPreferences.longitude==null){
      toast('error','Save a prayer location before selecting habit templates.');
      return;
    }
    const r=await importHabitTemplate(template.id, selectedTemplate===template.id && selectedHabits.length ? selectedHabits : undefined);
    if(!r.ok){toast('error',r.error);return;}
    await reload('habits');
    setTemplateOpen(false);
    setSelectedTemplate(null);
    toast('ok',r.data.added ? `${template.name}: ${r.data.added} habit${r.data.added===1?'':'s'} added` : `${template.name} habits are already in your account`);
  };

  return <div className="grid gap-6 lg:grid-cols-3">
    <ManuscriptContentFrame className="card p-5 lg:col-span-3" aria-labelledby="ayah-heading">
      <p className="eyebrow">Ayah of the Day</p>
      {ayahError&&<p role="alert" className="mt-3 text-sm text-danger">{ayahError}</p>}
      {ayah&&<><h2 id="ayah-heading" className="serif mt-2 text-2xl">{ayah.surah_name} · {ayah.surah_number}:{ayah.ayah_number}</h2><p dir="rtl" lang="ar" className="arabic-text mt-4 text-right text-2xl leading-10">{ayah.arabic}</p><p className="mt-3 text-sm leading-7">{ayah.translation}</p><p className="mt-3 text-xs text-muted">Translation: {ayah.translator} · <a className="underline underline-offset-2" href={ayah.source_url} target="_blank" rel="noreferrer">Source</a></p></>}
    </ManuscriptContentFrame>
    <ManuscriptContentFrame className="card p-5 lg:col-span-2" aria-labelledby="hadith-heading">
      <div className="flex items-start justify-between gap-3"><div><p className="eyebrow">Hadith of the Day</p><h2 id="hadith-heading" className="serif mt-2 text-2xl">{(exploredHadith||hadith)?.book??'Loading guidance'}</h2></div><Button onClick={()=>loadHadith(true)} aria-label="Explore another Hadith"><RefreshCw className="h-4 w-4"/></Button></div>
      {(exploredHadith||hadith)&&<><p dir="rtl" lang="ar" className="arabic-text mt-4 text-right text-2xl leading-10">{(exploredHadith||hadith)?.arabic}</p><p className="mt-3 text-sm leading-7">{(exploredHadith||hadith)?.english}</p><p className="mt-4 text-xs text-muted">{(exploredHadith||hadith)?.attribution}</p></>}
    </ManuscriptContentFrame>
    <section className="card bg-elevated p-5" aria-labelledby="prayer-heading">
      <div className="flex items-center justify-between"><p id="prayer-heading" className="eyebrow">Prayer Times</p><span className="text-xs text-accent-strong">Automatic</span></div>
      {(prayerPreferencesLoading||prayerTimesLoading)&&<p role="status" className="mt-4 text-sm text-muted">Loading saved prayer location…</p>}
      {!prayerPreferencesLoading&&prayerPreferences?.latitude==null&&!prayerTimesError&&<div className="mt-4"><p className="mb-3 text-sm text-muted">Set your prayer location from your Profile to see local prayer times.</p><Link className="text-sm text-accent-strong underline underline-offset-4" href="/settings/prayer">Open prayer and location settings</Link></div>}
      {prayerTimesError&&<p role="alert" className="mt-3 text-sm text-danger">{prayerTimesError}</p>}
      {prayerList.length>0&&<><p className="mt-3 text-xs text-muted">{prayerPreferences?.location_name} · {prayerTimezone}</p><ul className="mt-3 divide-y divide-line/10">{prayerList.map(p=><li key={p.name} className={`flex justify-between py-2 text-sm ${next?.name===p.name?'text-accent-strong':''}`}><span>{p.name}</span><span className="tabular-nums">{formatTime(p.time,true)}</span></li>)}</ul>{next&&<p className="mt-3 text-xs text-muted">Next: {next.name} · {countdown}</p>}<Link className="mt-3 inline-block text-sm text-accent-strong underline underline-offset-4" href="/settings/prayer">Manage location and prayer settings</Link></>}
    </section>
    {showTemplates&&<section className="card p-5 lg:col-span-3">
      <div className="flex items-end justify-between gap-3"><div><p className="eyebrow">Build Your First Routine</p><h2 className="serif mt-2 text-2xl">Start with a proven template</h2></div><Button onClick={()=>setTemplateOpen(v=>!v)}>{templateOpen?'Close':'Browse templates'}</Button></div>
      {templateOpen&&(!profile.onboarded||!prayerPreferences||prayerPreferences.latitude==null||prayerPreferences.longitude==null)&&<div className="mt-4 rounded-md border border-line/10 p-4">
        <p className="text-sm text-muted">Complete your profile and save a prayer location before choosing habit templates.</p>
        <Link className="mt-3 inline-block text-sm text-accent-strong underline underline-offset-4" href={!profile.onboarded?'/onboarding':'/settings/prayer'}>{!profile.onboarded?'Complete profile':'Save prayer location'}</Link>
      </div>}
      {templateOpen&&(profile.onboarded&&prayerPreferences?.latitude!=null&&prayerPreferences?.longitude!=null)&&<div className="mt-4 grid gap-3 sm:grid-cols-2">
        {templates.map(t=><article key={t.id} className="rounded-md border border-line/10 p-4">
          <div className="flex items-start justify-between gap-3"><div><h3 className="font-semibold">{t.name}</h3><p className="mt-1 text-xs text-muted">{t.description}</p></div><span className="shrink-0 rounded-full bg-line/5 px-2 py-1 text-xs text-muted">{t.habits.length} habits</span></div>
          <Button size="sm" className="mt-3" onClick={()=>{setSelectedTemplate(t.id);setSelectedHabits(t.habits.filter(h=>!h.prayer_key&&!/^(pray|prayer)\b/i.test(h.name)&&!/salah/i.test(h.name)).map(h=>h.name));}}>{selectedTemplate===t.id?'Previewed':'Preview habits'}</Button>
          {selectedTemplate===t.id&&<ul className="mt-3 space-y-1.5 border-t border-line/10 pt-3">
            {t.habits.filter(h=>!h.prayer_key&&!/^(pray|prayer)\b/i.test(h.name)&&!/salah/i.test(h.name)).map((habit,index)=><li key={`${t.id}:${index}`} className="flex items-start justify-between gap-3 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={selectedHabits.includes(habit.name)} onChange={(event)=>setSelectedHabits(rows=>event.target.checked?[...rows,habit.name]:rows.filter(name=>name!==habit.name))}/><span>{habit.name}</span></label>
              <span className="shrink-0 text-xs capitalize text-muted">{habit.prayer_key?`${habit.prayer_key} time`:habit.type==='checkbox'?'Daily':`${habit.target??''} ${habit.unit??(habit.type==='duration'?'min':'')}`}</span>
            </li>)}
          </ul>}
          <Button className="mt-4 w-full" onClick={()=>importTemplate(t)}>Use this template</Button>
        </article>)}
      </div>}
    </section>}
  </div>;
}
