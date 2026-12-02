'use client';
import { useEffect, useState } from 'react';
import { LocateFixed, MapPin } from 'lucide-react';
import { savePrayerPreferences } from '@/app/actions';
import { createClient } from '@/lib/supabase/client';
import type { PrayerPreferences } from '@/lib/types';
import { Button, Field, Input, Select, useToast } from './ui';

type Place = { display_name:string; lat:string; lon:string };
type Choice = { latitude:number; longitude:number; location_name:string; timezone:string };
const METHODS: PrayerPreferences['calculation_method'][]=['MWL','ISNA','Egypt','Makkah','Karachi','Tehran','Jafari'];

export function PrayerLocationEditor({onSaved}:{onSaved:(choice:Choice)=>void}) {
  const toast=useToast();
  const [query,setQuery]=useState('');
  const [places,setPlaces]=useState<Place[]>([]);
  const [method,setMethod]=useState<PrayerPreferences['calculation_method']>('MWL');
  const [asr,setAsr]=useState<PrayerPreferences['asr_method']>('standard');
  const [existing,setExisting]=useState<PrayerPreferences|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState<string|null>(null);

  useEffect(()=>{
    createClient().from('prayer_preferences').select('*').maybeSingle().then(({data})=>{
      if(!data)return;
      setExisting(data as PrayerPreferences);
      if(data.calculation_method&&METHODS.includes(data.calculation_method))setMethod(data.calculation_method);
      if(data.asr_method==='hanafi'||data.asr_method==='standard')setAsr(data.asr_method);
    });
  },[]);

  const save=async(latitude:number,longitude:number,location_name:string)=>{
    const timezone=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';
    const r=await savePrayerPreferences({
      latitude,longitude,location_name,timezone,calculation_method:method,asr_method:asr,
      prayer_notifications:existing?.prayer_notifications??false,
    });
    if(!r.ok){toast('error',r.error);return;}
    setExisting({latitude,longitude,location_name,timezone,calculation_method:method,asr_method:asr,prayer_notifications:existing?.prayer_notifications??false});
    onSaved({latitude,longitude,location_name,timezone});
  };
  const updateSettings=async()=>{
    if(existing?.latitude==null||existing.longitude==null){toast('error','Choose a location first.');return;}
    await save(existing.latitude,existing.longitude,existing.location_name||'Saved location');
  };
  const search=async()=>{
    if(query.trim().length<2){setError('Enter a city, town, or place name.');return;}
    setBusy(true);setError(null);setPlaces([]);
    try{
      const url=`https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&q=${encodeURIComponent(query.trim())}`;
      const response=await fetch(url,{headers:{Accept:'application/json'}});
      if(!response.ok)throw new Error('Place search is currently unavailable.');
      const result=await response.json() as Place[];
      setPlaces(result);
      if(result.length===0)setError('No matching places found. Try a nearby city or a more specific name.');
    }catch(e){setError(e instanceof Error?e.message:'Could not search for that place.');}
    finally{setBusy(false);}
  };
  const current=()=>{
    if(!navigator.geolocation){setError('Location services are not available in this browser.');return;}
    setBusy(true);setError(null);
    navigator.geolocation.getCurrentPosition(async({coords})=>{
      await save(coords.latitude,coords.longitude,'Current location');
      setBusy(false);
    },()=>{
      setBusy(false);
      setError('Location permission was denied or unavailable. Search for a place name instead.');
    },{enableHighAccuracy:false,timeout:12000,maximumAge:3600000});
  };
  return <div className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Calculation method">{id=><Select id={id} value={method} onChange={e=>setMethod(e.target.value as PrayerPreferences['calculation_method'])}>{METHODS.map(m=><option key={m} value={m}>{m==='MWL'?'Muslim World League':m==='ISNA'?'ISNA':m==='Egypt'?'Egyptian General Authority':m==='Makkah'?'Umm al-Qura (Makkah)':m==='Karachi'?'University of Islamic Sciences, Karachi':m==='Tehran'?'Institute of Geophysics, Tehran':'Shia Ithna-Ashari (Jafari)'}</option>)}</Select>}</Field>
      <Field label="Asr calculation">{id=><Select id={id} value={asr} onChange={e=>setAsr(e.target.value as PrayerPreferences['asr_method'])}><option value="standard">Standard</option><option value="hanafi">Hanafi</option></Select>}</Field>
    </div>
    {existing?.location_name&&<p className="text-xs text-muted">Saved place: {existing.location_name}</p>}
    {existing?.latitude!=null&&<Button onClick={updateSettings} loading={busy}>Save prayer settings</Button>}
    <div className="flex flex-wrap gap-2">
      <Button onClick={current} loading={busy}><LocateFixed className="h-4 w-4"/>Use current location</Button>
      <span className="self-center text-xs text-muted">Or search for a place</span>
    </div>
    <div className="flex gap-2">
      <Input aria-label="City or place name" placeholder="City, town, or place" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();search();}}}/>
      <Button onClick={search} loading={busy}><MapPin className="h-4 w-4"/>Search</Button>
    </div>
    {error&&<p role="alert" className="text-sm text-danger">{error}</p>}
    {places.length>0&&<ul className="space-y-1" aria-label="Place search results">{places.map(place=><li key={`${place.lat}:${place.lon}`}>
      <button onClick={()=>save(Number(place.lat),Number(place.lon),place.display_name)} className="w-full rounded-md border border-line/10 px-3 py-2 text-left text-sm hover:bg-line/5">
        <span className="block">{place.display_name}</span>
      </button>
    </li>)}</ul>}
    <p className="text-xs text-muted">Place search is provided by OpenStreetMap Nominatim. Location is stored with your prayer preferences to calculate local times.</p>
  </div>;
}
