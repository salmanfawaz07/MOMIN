import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import webpush from 'web-push';
import { createAdminClient } from '@/lib/supabase/admin';

function currentMinutes(timezone:string) {
  try {
    const parts=new Intl.DateTimeFormat('en-GB',{timeZone:timezone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());
    const get=(type:string)=>Number(parts.find(p=>p.type===type)?.value??0);
    return get('hour')*60+get('minute');
  } catch { return new Date().getUTCHours()*60+new Date().getUTCMinutes(); }
}
function localDate(timezone:string) {
  try { return new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()).replace(/\//g,'-'); }
  catch { return new Date().toISOString().slice(0,10); }
}
function isQuiet(mins:number,prefs:any) {
  if(!prefs.quiet_start||!prefs.quiet_end)return false;
  const [sh,sm]=(prefs.quiet_start as string).split(':').map(Number), [eh,em]=(prefs.quiet_end as string).split(':').map(Number);
  const start=sh*60+sm,end=eh*60+em;
  return start<=end ? mins>=start&&mins<=end : mins>=start||mins<=end;
}

export async function POST(req:NextRequest) {
  const secret=process.env.CRON_SECRET;
  if(!secret||req.headers.get('authorization')!==`Bearer ${secret}`)return NextResponse.json({error:'Unauthorized'},{status:401});
  const publicKey=process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, privateKey=process.env.VAPID_PRIVATE_KEY;
  if(!publicKey||!privateKey||!process.env.VAPID_SUBJECT)return NextResponse.json({error:'Push is not configured'},{status:503});
  webpush.setVapidDetails(process.env.VAPID_SUBJECT,publicKey,privateKey);
  const sb=createAdminClient();
  const {data:prefs,error}=await sb.from('notification_preferences').select('user_id,enabled,preferences').eq('enabled',true);
  if(error)return NextResponse.json({error:'Could not load preferences'},{status:500});
  let sent=0;
  for(const pref of prefs??[]){
    const prefsJson=pref.preferences??{};
    const [profileResult,habitsResult,subsResult]=await Promise.all([
      sb.from('profiles').select('timezone').eq('id',pref.user_id).maybeSingle(),
      sb.from('habits').select('id,name,status').eq('user_id',pref.user_id).eq('status','active'),
      sb.from('push_subscriptions').select('id,endpoint,p256dh,auth').eq('user_id',pref.user_id).eq('active',true),
    ]);
    const timezone=profileResult.data?.timezone||'UTC', now=currentMinutes(timezone), date=localDate(timezone);
    if(isQuiet(now,prefsJson))continue;
    const muted=new Set(prefsJson.muted_habits??[]);
    for(const habit of habitsResult.data??[]){
      if(muted.has(habit.id))continue;
      const schedule=await sb.from('habit_schedules').select('reminder_time,start_date,effective_from').eq('habit_id',habit.id).lte('effective_from',date).order('effective_from',{ascending:false}).limit(1).maybeSingle();
      const time=schedule.data?.reminder_time;
      if(!time||time.length<5)continue;
      const [h,m]=time.slice(0,5).split(':').map(Number), due=h*60+m;
      if(now<due||now-due>5)continue;
      for(const sub of subsResult.data??[]){
        try{
          await webpush.sendNotification({endpoint:sub.endpoint,keys:{p256dh:sub.p256dh,auth:sub.auth}},JSON.stringify({title:'MOMIN reminder',body:habit.name,tag:`${date}:${habit.id}`,url:'/home'}));
          sent++;
        }catch(e:any){
          if(e?.statusCode===404||e?.statusCode===410)await sb.from('push_subscriptions').update({active:false}).eq('id',sub.id);
        }
      }
    }
  }
  return NextResponse.json({sent});
}
