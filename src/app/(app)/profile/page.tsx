'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Award, Bell, CalendarDays, ChevronRight, LogOut, MapPin, Shield, SlidersHorizontal, Target, UserRound, Paintbrush } from 'lucide-react';
import { Avatar } from '@/components/shell';
import { useApp } from '@/components/data';
import { Button, useToast } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';

type Achievement={key:string;title:string;description:string;icon:string};
const shortcuts=[
  {href:'/settings/personal',label:'Personal information',description:'Name, email, and profile picture',Icon:UserRound},
  {href:'/settings/notifications',label:'Notifications',description:'Reminder permissions and quiet hours',Icon:Bell},
  {href:'/settings/prayer',label:'Prayer and location',description:'Prayer calculation and saved place',Icon:MapPin},
  {href:'/settings/privacy',label:'Privacy and security',description:'Password, sessions, and data export',Icon:Shield},
  {href:'/settings/datetime',label:'General settings',description:'Timezone, calendar, and time display',Icon:SlidersHorizontal},
  {href:'/settings/appearance',label:'Appearance',description:'Dark and light themes',Icon:Paintbrush},
];

export default function ProfilePage(){
  const {profile,compsBy,overall}=useApp();
  const toast=useToast();
  const router=useRouter();
  const [completedGoals,setCompletedGoals]=useState(0);
  const [achievements,setAchievements]=useState<Achievement[]>([]);
  const [earned,setEarned]=useState<Set<string>>(new Set());
  const [signingOut,setSigningOut]=useState(false);
  const totalCompleted=useMemo(()=>{
    let total=0;
    compsBy.forEach(completions=>completions.forEach(c=>{if(c.status==='completed')total++;}));
    return total;
  },[compsBy]);
  useEffect(()=>{
    (async()=>{
      const sb=createClient();
      const [goals,definitions,userAchievements]=await Promise.all([
        sb.from('goals').select('id',{count:'exact',head:true}).eq('status','completed'),
        sb.from('achievements').select('key,title,description').order('threshold'),
        sb.from('user_achievements').select('achievement_key'),
      ]);
      if(goals.error||definitions.error||userAchievements.error){toast('error','Could not load profile statistics.');return;}
      setCompletedGoals(goals.count??0);
      setAchievements((definitions.data??[]) as Achievement[]);
      setEarned(new Set((userAchievements.data??[]).map((a:any)=>a.achievement_key)));
    })();
  },[toast]);
  const signOut=async()=>{
    setSigningOut(true);
    const {error}=await createClient().auth.signOut();
    setSigningOut(false);
    if(error){toast('error','Could not sign out. Please try again.');return;}
    router.replace('/login');router.refresh();
  };
  const created=profile.account_created_at
    ?new Intl.DateTimeFormat(undefined,{year:'numeric',month:'long',day:'numeric'}).format(new Date(profile.account_created_at))
    :'';
  const badges=achievements.filter(a=>earned.has(a.key)).slice(0,4);
  const shareAchievement=async(achievement:Achievement)=>{
    const text=`I unlocked "${achievement.title}" in MOMIN.`;
    try {
      await navigator.clipboard.writeText(text);
      toast('ok','Achievement text copied');
    } catch {
      // User cancelled sharing or the browser denied it.
    }
  };
  return <div className="mx-auto max-w-3xl animate-rise space-y-5">
    <header className="card flex items-center gap-4 p-5 sm:p-6">
      <Avatar size={64}/>
      <div className="min-w-0 flex-1"><p className="eyebrow">Your profile</p><h1 className="serif mt-1 truncate text-3xl">{profile.display_name}</h1><p className="truncate text-sm text-muted">{profile.email}</p>{created&&<p className="mt-1 flex items-center gap-1.5 text-xs text-muted"><CalendarDays className="h-3 w-3"/>Member since {created}</p>}</div>
      <Link href="/settings/personal" className="shrink-0 rounded-md border border-line/15 px-3 py-2 text-sm hover:bg-line/5">Edit</Link>
    </header>

    <section aria-label="Profile statistics" className="grid grid-cols-3 gap-3">
      {[{label:'Completed habits',value:totalCompleted,Icon:Target},{label:'Longest streak',value:`${overall.longest}d`,Icon:CalendarDays},{label:'Goals completed',value:completedGoals,Icon:Award}].map(stat=><article key={stat.label} className="card min-w-0 p-4 text-center"><stat.Icon className="mx-auto h-4 w-4 text-accent-strong"/><p className="serif mt-1 text-2xl tabular-nums">{stat.value}</p><p className="mt-1 text-[10px] leading-4 text-muted sm:text-xs">{stat.label}</p></article>)}
    </section>

    <section className="card p-5">
      <div className="flex items-center justify-between gap-3"><div><p className="eyebrow">Milestones</p><h2 className="serif mt-1 text-2xl">Achievements</h2></div><Link href="/settings/achievements" className="flex items-center gap-1 text-sm text-accent-strong hover:underline">View all <ChevronRight className="h-4 w-4"/></Link></div>
      {badges.length===0?<p className="mt-4 text-sm text-muted">Your earned milestones will appear here as you progress.</p>:<ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">{badges.map(b=><li key={b.key} className="rounded-md border border-accent-strong/20 bg-accent-strong/5 p-3"><Award className="h-4 w-4 text-accent-strong"/><p className="mt-2 text-sm font-medium">{b.title}</p><p className="mt-1 text-xs text-muted">{b.description}</p><button type="button" onClick={()=>void shareAchievement(b)} className="mt-3 text-[11px] font-medium text-accent-strong underline underline-offset-2">Share achievement</button></li>)}</ul>}
    </section>

    <section aria-label="Profile settings" className="card divide-y divide-line/10 px-4">
      {shortcuts.map(({href,label,description,Icon})=><Link key={href} href={href} className="flex items-center gap-3 py-3.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-line/5 text-accent-strong"><Icon className="h-4 w-4"/></span>
        <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{label}</span><span className="mt-0.5 block text-xs text-muted">{description}</span></span><ChevronRight className="h-4 w-4 shrink-0 text-muted"/>
      </Link>)}
      {profile.role==='admin'&&<Link href="/admin" className="flex items-center gap-3 py-3.5"><span className="flex h-9 w-9 items-center justify-center rounded-md bg-line/5 text-accent-strong"><Award className="h-4 w-4"/></span><span className="flex-1"><span className="block text-sm font-medium">Admin Panel</span><span className="mt-0.5 block text-xs text-muted">Manage MOMIN content and settings</span></span><ChevronRight className="h-4 w-4 text-muted"/></Link>}
    </section>

    <div className="flex justify-end"><Button variant="ghost" loading={signingOut} onClick={signOut}><LogOut className="h-4 w-4"/>Sign out</Button></div>
  </div>;
}
