'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { RefreshCw } from 'lucide-react';
import { saveHabit, savePrayerPreferences } from '@/app/actions';
import { createClient } from '@/lib/supabase/client';
import type { Hadith, QuranVerse } from '@/lib/types';
import { minutesNowIn, todayIn } from '@/lib/dates.ts';
import { useApp } from './data';
import { Button, useToast } from './ui';

type PrayerTimes = { Fajr:string; Dhuhr:string; Asr:string; Maghrib:string; Isha:string };
type TemplateHabit = { name:string; type:'checkbox'|'numeric'|'duration'; target?:number; unit?:string };
type HabitTemplate = { id:string; name:string; description:string; habits:TemplateHabit[] };
const METHODS: Record<string,number>={MWL:3,ISNA:2,Egypt:5,Makkah:4,Karachi:1,Tehran:7,Jafari:0};

export function IslamicDashboard({showTemplates}:{showTemplates:boolean}) {
  const { profile,today,now,habits,reload } = useApp();
  const toast=useToast();
  const [hadith,setHadith]=useState<Hadith|null>(null);
  const [exploredHadith,setExploredHadith]=useState<Hadith|null>(null);
  const [ayah,setAyah]=useState<QuranVerse|null>(null);
  const [ayahError,setAyahError]=useState<string|null>(null);
  const [prayers,setPrayers]=useState<PrayerTimes|null>(null);
  const [locationState,setLocationState]=useState<'loading'|'unconfigured'|'ready'>('loading');
  const [locationName,setLocationName]=useState('');
  const [prayerTimezone,setPrayerTimezone]=useState(profile.timezone);
  const [method,setMethod]=useState('MWL');
  const [asrMethod,setAsrMethod]=useState<'standard'|'hanafi'>('standard');
  const [templates,setTemplates]=useState<HabitTemplate[]>([]);
  const [templateOpen,setTemplateOpen]=useState(false);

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

  const fetchPrayer=async(lat:number,lng:number,calcMethod:string,asr:'standard'|'hanafi',timezone:string):Promise<string>=>{
    const ymd=todayIn(timezone,new Date());
    const date=ymd.split('-').reverse().join('-');
    const res=await fetch(`https://api.aladhan.com/v1/timings/${date}?latitude=${lat}&longitude=${lng}&method=${METHODS[calcMethod]??3}&school=${asr==='hanafi'?1:0}`);
    if(!res.ok)throw new Error('Prayer times unavailable');
    const json=await res.json();
    if(!json.data?.timings)throw new Error('Prayer timings were not returned');
    setPrayers({Fajr:json.data.timings.Fajr,Dhuhr:json.data.timings.Dhuhr,Asr:json.data.timings.Asr,Maghrib:json.data.timings.Maghrib,Isha:json.data.timings.Isha});
    const actualTimezone=String(json.data.meta?.timezone||timezone);
    setPrayerTimezone(actualTimezone);
    return actualTimezone;
  };
  useEffect(()=>{
    (async()=>{
      const {data,error}=await createClient().from('prayer_preferences').select('*').maybeSingle();
      if(error){toast('error','Could not load prayer preferences.');setLocationState('unconfigured');return;}
      if(data?.latitude!=null&&data?.longitude!=null){
        const calcMethod=data.calculation_method||'MWL';
        const asr=data.asr_method==='hanafi'?'hanafi':'standard';
        const timezone=data.timezone||profile.timezone;
        setLocationName(data.location_name||'Saved location');setMethod(calcMethod);setAsrMethod(asr);setPrayerTimezone(timezone);
        try{
          const actualTimezone=await fetchPrayer(Number(data.latitude),Number(data.longitude),calcMethod,asr,timezone);
          if(actualTimezone!==timezone){
            const updated=await savePrayerPreferences({latitude:Number(data.latitude),longitude:Number(data.longitude),location_name:data.location_name||'Saved location',timezone:actualTimezone,calculation_method:calcMethod,asr_method:asr,prayer_notifications:data.prayer_notifications??false});
            if(!updated.ok)toast('error',updated.error);
          }
          setLocationState('ready');
        }
        catch{setLocationState('unconfigured');toast('error','Prayer times could not be calculated. Check your connection or update your location.');}
      }else setLocationState('unconfigured');
    })();
  },[today,profile.timezone]);

  useEffect(()=>{
    if(!showTemplates)return;
    createClient().from('habit_templates').select('*').eq('published',true).then(({data,error})=>{
      if(error){toast('error','Could not load routine templates.');return;}
      setTemplates((data??[]) as HabitTemplate[]);
    });
  },[showTemplates]);

  const prayerList=useMemo(()=>prayers?Object.entries(prayers).map(([name,time])=>({name,time})):[],[prayers]);
  const next=useMemo(()=>{
    if(!prayers)return null;
    const mins=minutesNowIn(prayerTimezone,now);
    return prayerList.find(p=>{const [h,m]=p.time.split(':').map(Number);return h*60+m>mins})??prayerList[0];
  },[prayers,prayerList,now,prayerTimezone]);
  const countdown=useMemo(()=>{
    if(!next)return '';
    const [h,m]=next.time.split(':').map(Number);
    let diff=h*60+m-minutesNowIn(prayerTimezone,now);
    if(diff<0)diff+=1440;
    return `${Math.floor(diff/60)}h ${diff%60}m`;
  },[next,now,prayerTimezone]);

  const importTemplate=async(template:HabitTemplate)=>{
    for(const h of template.habits??[]){
      const r=await saveHabit({
        name:h.name,description:'',category_id:null,new_category:'',icon:null,
        habit_type:h.type,
        target_value:h.type==='checkbox'?null:h.target??null,unit:h.type==='checkbox'?null:h.unit??(h.type==='duration'?'min':null),
        increment:1,threshold:100,recurrence_type:'daily',selected_days:[],weekly_target:null,
        interval_days:null,start_date:today,end_date:null,reminder_time:null,active:true,
      });
      if(!r.ok){toast('error',r.error);return;}
    }
    await reload('habits');setTemplateOpen(false);toast('ok',`${template.name} imported`);
  };

  return <div className="grid gap-6 lg:grid-cols-3">
    <section className="card p-5 lg:col-span-3" aria-labelledby="ayah-heading">
      <p className="eyebrow">Ayah of the Day</p>
      {ayahError&&<p role="alert" className="mt-3 text-sm text-danger">{ayahError}</p>}
      {ayah&&<><h2 id="ayah-heading" className="serif mt-2 text-2xl">{ayah.surah_name} · {ayah.surah_number}:{ayah.ayah_number}</h2><p dir="rtl" className="mt-4 text-right font-serif text-2xl leading-10">{ayah.arabic}</p><p className="mt-3 text-sm leading-7">{ayah.translation}</p><p className="mt-3 text-xs text-muted">Translation: {ayah.translator} · <a className="underline underline-offset-2" href={ayah.source_url} target="_blank" rel="noreferrer">Source</a></p></>}
    </section>
    <section className="card p-5 lg:col-span-2" aria-labelledby="hadith-heading">
      <div className="flex items-start justify-between gap-3"><div><p className="eyebrow">Hadith of the Day</p><h2 id="hadith-heading" className="serif mt-2 text-2xl">{(exploredHadith||hadith)?.book??'Loading guidance'}</h2></div><Button onClick={()=>loadHadith(true)} aria-label="Explore another Hadith"><RefreshCw className="h-4 w-4"/></Button></div>
      {(exploredHadith||hadith)&&<><p dir="rtl" className="mt-4 text-right font-serif text-2xl leading-10">{(exploredHadith||hadith)?.arabic}</p><p className="mt-3 text-sm leading-7">{(exploredHadith||hadith)?.english}</p><p className="mt-4 text-xs text-muted">{(exploredHadith||hadith)?.attribution}</p></>}
    </section>
    <section className="card p-5" aria-labelledby="prayer-heading">
      <div className="flex items-center justify-between"><p id="prayer-heading" className="eyebrow">Prayer Times</p><span className="text-xs text-accent-strong">Automatic</span></div>
      {locationState==='loading'&&<p className="mt-4 text-sm text-muted">Loading saved prayer location…</p>}
      {locationState==='unconfigured'&&<div className="mt-4"><p className="mb-3 text-sm text-muted">Set your prayer location from your Profile to see local prayer times.</p><Link className="text-sm text-accent-strong underline underline-offset-4" href="/settings/prayer">Open prayer and location settings</Link></div>}
      {prayerList.length>0&&<><p className="mt-3 text-xs text-muted">{locationName}</p><ul className="mt-3 divide-y divide-line/10">{prayerList.map(p=><li key={p.name} className={`flex justify-between py-2 text-sm ${next?.name===p.name?'text-accent-strong':''}`}><span>{p.name}</span><span className="tabular-nums">{p.time}</span></li>)}</ul>{next&&<p className="mt-3 text-xs text-muted">Next: {next.name} · {countdown}</p>}<Link className="mt-3 inline-block text-sm text-accent-strong underline underline-offset-4" href="/settings/prayer">Manage location and prayer settings</Link></>}
    </section>
    {showTemplates&&<section className="card p-5 lg:col-span-3">
      <div className="flex items-end justify-between gap-3"><div><p className="eyebrow">Build Your First Routine</p><h2 className="serif mt-2 text-2xl">Start with a proven template</h2></div><Button onClick={()=>setTemplateOpen(v=>!v)}>{templateOpen?'Close':'Browse templates'}</Button></div>
      {templateOpen&&<div className="mt-4 grid gap-3 sm:grid-cols-2">
        {templates.map(t=><article key={t.id} className="rounded-md border border-line/10 p-4">
          <div className="flex items-start justify-between gap-3"><div><h3 className="font-semibold">{t.name}</h3><p className="mt-1 text-xs text-muted">{t.description}</p></div><span className="shrink-0 rounded-full bg-line/5 px-2 py-1 text-xs text-muted">{t.habits.length} habits</span></div>
          <ul className="mt-3 space-y-1.5 border-t border-line/10 pt-3">
            {t.habits.map((habit,index)=><li key={`${t.id}:${index}`} className="flex items-start justify-between gap-3 text-sm">
              <span>{habit.name}</span>
              <span className="shrink-0 text-xs capitalize text-muted">{habit.type==='checkbox'?'Daily':`${habit.target??''} ${habit.unit??(habit.type==='duration'?'min':'')}`}</span>
            </li>)}
          </ul>
          <Button className="mt-4 w-full" onClick={()=>importTemplate(t)}>Use this template</Button>
        </article>)}
      </div>}
    </section>}
  </div>;
}
