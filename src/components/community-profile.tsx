'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarDays, MessageCircle, UserRound } from 'lucide-react';
import { setCommunityBlock, startCommunityConversation, toggleCommunityFollow } from '@/app/actions';
import { useApp } from '@/components/data';
import { createClient } from '@/lib/supabase/client';
import type { CommunityPost, CommunityProfile } from '@/lib/types';
import { Button, ConfirmDialog, useToast } from './ui';
import { CommunityAvatar, CommunityPostCard, ReportDialog, type FeedItem } from './community-feed';

type Props={profile:CommunityProfile};
type Achievement={key:string;title:string;description:string;icon:string};
export function CommunityPublicProfile({profile:person}:Props) {
  const {profile:me}=useApp();
  const toast=useToast();
  const router=useRouter();
  const [following,setFollowing]=useState(false);
  const [followers,setFollowers]=useState(0);
  const [followingCount,setFollowingCount]=useState(0);
  const [badges,setBadges]=useState<Achievement[]>([]);
  const [posts,setPosts]=useState<FeedItem[]>([]);
  const [loading,setLoading]=useState(true);
  const [loadError,setLoadError]=useState('');
  const [busy,setBusy]=useState(false);
  const [blockOpen,setBlockOpen]=useState(false);
  const [reportOpen,setReportOpen]=useState(false);
  const isSelf=person.user_id===me.id;

  const load=async()=>{
    setLoading(true);setLoadError('');
    const sb=createClient();
    const [followerRows,followingRows,relation,earned,postRows]=await Promise.all([
      sb.from('community_follows').select('follower_id',{count:'exact',head:true}).eq('followee_id',person.user_id),
      sb.from('community_follows').select('followee_id',{count:'exact',head:true}).eq('follower_id',person.user_id),
      isSelf?Promise.resolve({data:null,error:null}):sb.from('community_follows').select('follower_id').eq('follower_id',me.id).eq('followee_id',person.user_id).maybeSingle(),
      person.show_achievements?sb.from('user_achievements').select('achievement_key').eq('user_id',person.user_id):Promise.resolve({data:[],error:null}),
      person.show_posts?sb.from('community_posts').select('*').eq('author_id',person.user_id).eq('status','published').order('created_at',{ascending:false}).limit(30):Promise.resolve({data:[],error:null}),
    ]);
    if(followerRows.error||followingRows.error||relation.error||earned.error||postRows.error){setLoading(false);setLoadError('Could not load this public profile.');toast('error','Could not load this public profile.');return;}
    setFollowers(followerRows.count??0);setFollowingCount(followingRows.count??0);setFollowing(!!relation.data);
    if(earned.data?.length){
      const definitions=await sb.from('achievements').select('key,title,description,icon').in('key',earned.data.map((a:{achievement_key:string})=>a.achievement_key));
      if(definitions.error){setLoading(false);setLoadError('Could not load public achievements.');toast('error','Could not load public achievements.');return;}
      setBadges((definitions.data??[]) as Achievement[]);
    }else setBadges([]);
    const rows=(postRows.data??[]) as CommunityPost[];
    if(rows.length){
      const ids=rows.map(post=>post.id);
      const [likes,commentCounts]=await Promise.all([
        sb.from('community_likes').select('post_id,user_id').in('post_id',ids),
        Promise.all(rows.map(async post=>{
          const result=await sb.from('community_comments').select('id',{count:'exact',head:true}).eq('post_id',post.id);
          return {postId:post.id,count:result.count,error:result.error};
        })),
      ]);
      if(likes.error||commentCounts.some(result=>result.error)){setLoading(false);setLoadError('Could not load public posts.');toast('error','Could not load public posts.');return;}
      const commentsByPost=new Map(commentCounts.map(result=>[result.postId,result.count??0]));
      const items=await Promise.all(rows.map(async post=>{
        let imageUrl:string|null=null;
        if(post.image_path){
          const image=await sb.storage.from('community-media').createSignedUrl(post.image_path,3600);
          if(image.error){toast('error','A public post image could not be loaded.');}
          else imageUrl=image.data.signedUrl;
        }
        let achievement:Achievement|null=null;
        if(post.achievement_key){
          const result=await sb.from('achievements').select('key,title,description,icon').eq('key',post.achievement_key).maybeSingle();
          if(result.error){toast('error','Could not load a post achievement.');}
          else achievement=result.data as Achievement|null;
        }
        return {
          post,author:{user_id:person.user_id,username:person.username,display_name:person.display_name,avatar_url:person.avatar_url},
          achievement,imageUrl,
          likeIds:(likes.data??[]).filter((like:{post_id:string})=>like.post_id===post.id).map((like:{user_id:string})=>like.user_id),
          commentsCount:commentsByPost.get(post.id)??0,
        };
      }));
      setPosts(items);
    }else setPosts([]);
    setLoading(false);
  };
  useEffect(()=>{load();},[person.user_id]);
  const follow=async()=>{
    setBusy(true);const result=await toggleCommunityFollow(person.user_id,!following);setBusy(false);
    if(!result.ok){toast('error',result.error);return;}
    setFollowing(!following);setFollowers(count=>Math.max(0,count+(following?-1:1)));
  };
  const message=async()=>{
    setBusy(true);const result=await startCommunityConversation(person.user_id);setBusy(false);
    if(!result.ok){toast('error',result.error);return;}
    router.push(`/community?tab=messages&conversation=${result.data.id}`);
  };
  const block=async()=>{
    setBusy(true);const result=await setCommunityBlock(person.user_id,true);setBusy(false);
    if(!result.ok){toast('error',result.error);return;}
    setBlockOpen(false);router.push('/community');
  };
  const joined=new Intl.DateTimeFormat(undefined,{year:'numeric',month:'long'}).format(new Date(person.created_at));
  return <div className="mx-auto max-w-3xl space-y-5">
    <Link href="/community?tab=people" className="inline-flex items-center gap-1 text-sm text-accent-strong hover:underline">← Back to People</Link>
    <section className="card p-5 sm:p-7">
      <div className="flex flex-wrap items-start gap-4">
        <CommunityAvatar person={person} size={80}/>
        <div className="min-w-0 flex-1"><p className="eyebrow">MOMIN member</p><h1 className="serif mt-1 break-words text-3xl">{person.display_name}</h1><p className="text-sm text-muted">@{person.username}</p>{person.bio&&<p className="mt-3 whitespace-pre-wrap text-sm leading-6">{person.bio}</p>}<p className="mt-3 flex items-center gap-1.5 text-xs text-muted"><CalendarDays className="h-3.5 w-3.5"/>Joined {joined}</p></div>
        {!isSelf&&<div className="flex gap-2"><Button variant={following?'secondary':'primary'} loading={busy} onClick={follow}>{following?'Following':'Follow'}</Button><Button onClick={message} disabled={busy}><MessageCircle className="h-4 w-4"/>Message</Button></div>}
      </div>
      <div className="mt-5 flex gap-6 border-t border-line/10 pt-4 text-sm"><span><strong className="tabular-nums">{followers}</strong> <span className="text-muted">followers</span></span><span><strong className="tabular-nums">{followingCount}</strong> <span className="text-muted">following</span></span></div>
      {!isSelf&&<details className="relative mt-3"><summary className="cursor-pointer text-xs text-muted hover:text-fg">More options</summary><div className="mt-2 flex gap-2"><Button size="sm" onClick={()=>setReportOpen(true)}>Report profile</Button><Button size="sm" variant="danger" onClick={()=>setBlockOpen(true)}>Block</Button></div></details>}
    </section>
    {loadError&&<div className="card space-y-3 p-5"><p role="alert" className="text-sm text-danger">{loadError}</p><Button size="sm" onClick={()=>void load()}>Retry</Button></div>}
    {!loadError&&person.show_achievements&&<section className="card p-5">
      <p className="eyebrow">Achievements</p>
      {badges.length===0?<p className="mt-3 text-sm text-muted">No public achievements to show.</p>:<ul className="mt-3 grid gap-2 sm:grid-cols-2">{badges.map(b=><li key={b.key} className="rounded-md border border-accent-strong/20 bg-accent-strong/5 p-3"><p className="font-medium">{b.title}</p><p className="mt-1 text-xs text-muted">{b.description}</p></li>)}</ul>}
    </section>}
    {!loadError&&person.show_posts&&<section className="space-y-3"><div className="flex items-center gap-2"><UserRound className="h-4 w-4 text-accent-strong"/><h2 className="serif text-2xl">Posts</h2></div>
      {loading?<div className="card p-5 text-sm text-muted">Loading public profile…</div>:posts.length===0?<div className="card p-5 text-sm text-muted">No public posts yet.</div>:posts.map(item=><CommunityPostCard key={item.post.id} item={item} meId={me.id} onRefresh={load}/>)}
    </section>}
    {reportOpen&&<ReportDialog type="profile" id={person.user_id} onClose={()=>setReportOpen(false)}/>}
    <ConfirmDialog open={blockOpen} onClose={()=>setBlockOpen(false)} onConfirm={block} loading={busy} danger title="Block user" confirmLabel="Block" message={`Block ${person.display_name}? Their posts and messages will be hidden from you.`}/>
  </div>;
}
