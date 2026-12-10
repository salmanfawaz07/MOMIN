'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { MessageCircle, Search, UserRound } from 'lucide-react';
import { setCommunityBlock, startCommunityConversation, toggleCommunityFollow } from '@/app/actions';
import { useApp } from '@/components/data';
import { createClient } from '@/lib/supabase/client';
import type { CommunityProfile } from '@/lib/types';
import { Button, ConfirmDialog, Input, useToast } from './ui';
import { CommunityAvatar, ReportDialog } from './community-feed';

type Person=Pick<CommunityProfile,'user_id'|'username'|'display_name'|'avatar_url'|'bio'>;
type Achievement={key:string;title:string;description:string;icon:string};
type PersonCard=Person&{following:boolean;followers:number;followingCount:number;badges:Achievement[]};

export function CommunityPeople() {
  const {profile:me}=useApp();
  const toast=useToast();
  const router=useRouter();
  const [query,setQuery]=useState('');
  const [people,setPeople]=useState<PersonCard[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [report,setReport]=useState<Person|null>(null);
  const [block,setBlock]=useState<Person|null>(null);
  const [busyId,setBusyId]=useState<string|null>(null);
  const requestId=useRef(0);

  const load=async(search:string)=>{
    const request=++requestId.current;
    const isCurrent=()=>request===requestId.current;
    setLoading(true);setError('');
    const sb=createClient();
    const text=search.trim().replace(/[\\%_,().]/g,'');
    let rows:Person[]=[];
    if(text){
      const [names,users]=await Promise.all([
        sb.from('community_profiles').select('user_id,username,display_name,avatar_url,bio').eq('visibility','public').ilike('display_name',`%${text}%`).neq('user_id',me.id).limit(30),
        sb.from('community_profiles').select('user_id,username,display_name,avatar_url,bio').eq('visibility','public').ilike('username',`%${text}%`).neq('user_id',me.id).limit(30),
      ]);
      if(!isCurrent())return;
      if(names.error||users.error){setLoading(false);setError('Could not search community members.');toast('error','Could not search community members.');return;}
      rows=[...new Map([...(names.data??[]),...(users.data??[])].map((p:Person)=>[p.user_id,p])).values()];
    }else{
      const result=await sb.from('community_profiles').select('user_id,username,display_name,avatar_url,bio').eq('visibility','public').neq('user_id',me.id).order('created_at',{ascending:false}).limit(40);
      if(!isCurrent())return;
      if(result.error){setLoading(false);setError('Could not load community members.');toast('error','Could not load community members.');return;}
      rows=(result.data??[]) as Person[];
    }
    const ids=rows.map(p=>p.user_id);
    if(!isCurrent())return;
    if(!ids.length){setPeople([]);setLoading(false);return;}
    const [follows,followers,following,earned]=await Promise.all([
      sb.from('community_follows').select('followee_id').eq('follower_id',me.id).in('followee_id',ids),
      sb.from('community_follows').select('follower_id,followee_id').in('followee_id',ids),
      sb.from('community_follows').select('follower_id,followee_id').in('follower_id',ids),
      sb.from('user_achievements').select('user_id,achievement_key').in('user_id',ids),
    ]);
    if(!isCurrent())return;
    if(follows.error||followers.error||following.error||earned.error){setLoading(false);setError('Could not load member details.');toast('error','Could not load member details.');return;}
    const earnedRows=(earned.data??[]) as {user_id:string;achievement_key:string}[];
    const keys=[...new Set(earnedRows.map(a=>a.achievement_key))];
    const definitions=keys.length?await sb.from('achievements').select('key,title,description,icon').in('key',keys):{data:[],error:null};
    if(!isCurrent())return;
    if(definitions.error){setLoading(false);setError('Could not load achievement details.');toast('error','Could not load achievement details.');return;}
    const byKey=new Map((definitions.data??[]).map((a:Achievement)=>[a.key,a]));
    const followerCounts=new Map<string,number>(),followingCounts=new Map<string,number>();
    (followers.data??[]).forEach((row:{followee_id:string})=>followerCounts.set(row.followee_id,(followerCounts.get(row.followee_id)??0)+1));
    (following.data??[]).forEach((row:{follower_id:string})=>followingCounts.set(row.follower_id,(followingCounts.get(row.follower_id)??0)+1));
    const followed=new Set((follows.data??[]).map((r:{followee_id:string})=>r.followee_id));
    setPeople(rows.map(person=>({
      ...person,following:followed.has(person.user_id),
      followers:followerCounts.get(person.user_id)??0,
      followingCount:followingCounts.get(person.user_id)??0,
      badges:earnedRows.filter(a=>a.user_id===person.user_id).map(a=>byKey.get(a.achievement_key)).filter((a):a is Achievement=>!!a).slice(0,2),
    })));
    setLoading(false);
  };
  useEffect(()=>{const timer=setTimeout(()=>{load(query);},250);return()=>clearTimeout(timer);},[query,me.id]);

  const follow=async(person:PersonCard)=>{
    setBusyId(person.user_id);
    const result=await toggleCommunityFollow(person.user_id,!person.following);
    setBusyId(null);
    if(!result.ok){toast('error',result.error);return;}
    setPeople(list=>list.map(p=>p.user_id===person.user_id?{...p,following:!p.following,followers:Math.max(0,p.followers+(p.following?-1:1))}:p));
  };
  const message=async(person:PersonCard)=>{
    setBusyId(person.user_id);
    const result=await startCommunityConversation(person.user_id);
    setBusyId(null);
    if(!result.ok){toast('error',result.error);return;}
    router.push(`/community?tab=messages&conversation=${result.data.id}`);
  };
  const confirmBlock=async()=>{
    if(!block)return;
    setBusyId(block.user_id);
    const result=await setCommunityBlock(block.user_id,true);
    setBusyId(null);
    if(!result.ok){toast('error',result.error);return;}
    setBlock(null);await load(query);toast('ok','User blocked');
  };

  return <div className="space-y-5">
    <section className="space-y-4" aria-labelledby="people-heading">
      <div><p className="eyebrow">People</p><h2 id="people-heading" className="serif mt-1 text-2xl">Find your community.</h2><p className="mt-1 text-sm text-muted">Connect with people who have chosen to make their profiles public.</p></div>
      <div className="relative"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted"/><Input aria-label="Search people by name or username" placeholder="Search name or username" className="pl-9" value={query} onChange={e=>setQuery(e.target.value)}/></div>
      {loading?<div className="card p-6 text-sm text-muted">Loading people…</div>:error?<div className="card space-y-3 p-6 text-center"><p role="alert" className="text-sm text-danger">{error}</p><Button onClick={()=>load(query)}>Retry</Button></div>:people.length===0?<div className="card p-6 text-center"><UserRound className="mx-auto h-6 w-6 text-muted"/><p className="mt-2 text-sm text-muted">{query?'No public profiles match that search.':'No public community profiles yet. Make your profile public to help people find you.'}</p></div>:
        <ul className="grid gap-3 md:grid-cols-2">{people.map(person=><li key={person.user_id} className="card p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <Link href={`/community/u/${person.username}`}><CommunityAvatar person={person} size={52}/></Link>
            <div className="min-w-0 flex-1"><Link href={`/community/u/${person.username}`} className="truncate font-semibold hover:text-accent-strong">{person.display_name}</Link><p className="text-xs text-muted">@{person.username}</p><p className="mt-1 text-xs text-muted">{person.followers} followers · {person.followingCount} following</p></div>
            <details className="relative"><summary aria-label={`More options for ${person.display_name}`} className="cursor-pointer list-none px-1 text-lg text-muted">···</summary><div className="absolute right-0 z-10 mt-1 min-w-32 rounded-md border border-line/15 bg-surface p-1 shadow-soft"><button className="w-full rounded px-3 py-2 text-left text-sm hover:bg-line/5" onClick={()=>setReport(person)}>Report profile</button><button className="w-full rounded px-3 py-2 text-left text-sm text-danger hover:bg-danger/5" onClick={()=>setBlock(person)}>Block user</button></div></details>
          </div>
          {person.bio&&<p className="mt-3 line-clamp-2 text-sm text-muted">{person.bio}</p>}
          {person.badges.length>0&&<div className="mt-3 flex flex-wrap gap-1.5">{person.badges.map(b=><span key={b.key} className="rounded-full border border-accent-strong/20 px-2 py-1 text-[11px] text-accent-strong">{b.title}</span>)}</div>}
          <div className="mt-4 flex gap-2"><Button size="sm" variant={person.following?'secondary':'primary'} loading={busyId===person.user_id} onClick={()=>follow(person)}>{person.following?'Following':'Follow'}</Button><Button size="sm" onClick={()=>message(person)} disabled={busyId===person.user_id}><MessageCircle className="h-3.5 w-3.5"/>Message</Button></div>
        </li>)}</ul>}
    </section>
    {report&&<ReportDialog type="profile" id={report.user_id} onClose={()=>setReport(null)}/>}
    <ConfirmDialog open={!!block} onClose={()=>setBlock(null)} onConfirm={confirmBlock} loading={busyId===block?.user_id} danger title="Block user" confirmLabel="Block" message={`Block ${block?.display_name ?? 'this user'}? Their community posts and messages will be hidden from you.`}/>
  </div>;
}
