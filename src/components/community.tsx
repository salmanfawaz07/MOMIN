'use client';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, ImagePlus, MessageCircle, Users } from 'lucide-react';
import { createCommunityPost } from '@/app/actions';
import { useApp } from '@/components/data';
import { createClient } from '@/lib/supabase/client';
import type { CommunityPost, CommunityProfile } from '@/lib/types';
import { Button, Segmented, Textarea, useToast } from './ui';
import { CommunityAvatar, CommunityPostCard, type FeedItem } from './community-feed';
import { CommunityMessages } from './community-messages';
import { CommunityPeople } from './community-people';

type FeedMode='for-you'|'network';
type CommunitySection='posts'|'people'|'messages';
type Achievement={key:string;title:string;description:string;icon:string};
const PAGE_SIZE=20;

function PostComposer({onPosted}:{onPosted:()=>void}) {
  const {profile}=useApp();
  const toast=useToast();
  const [body,setBody]=useState('');
  const [achievementKey,setAchievementKey]=useState('');
  const [achievements,setAchievements]=useState<Achievement[]>([]);
  const [file,setFile]=useState<File|null>(null);
  const [preview,setPreview]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  useEffect(()=>{
    createClient().from('user_achievements').select('achievement_key').eq('user_id',profile.id).then(async({data,error:loadError})=>{
      if(loadError){setError('Could not load your achievements.');return;}
      const keys=(data??[]).map((row:{achievement_key:string})=>row.achievement_key);
      if(!keys.length){setAchievements([]);return;}
      const result=await createClient().from('achievements').select('key,title,description,icon').in('key',keys).order('threshold');
      if(result.error){setError('Could not load your achievement details.');return;}
      setAchievements((result.data??[]) as Achievement[]);
    });
  },[profile.id]);
  useEffect(()=>{
    if(!file){setPreview('');return;}
    const url=URL.createObjectURL(file);setPreview(url);return()=>URL.revokeObjectURL(url);
  },[file]);
  const chooseImage=(next:File|null)=>{
    setError('');
    if(!next){setFile(null);return;}
    if(!['image/jpeg','image/png','image/webp'].includes(next.type)){setFile(null);setError('Choose a JPEG, PNG, or WebP image.');return;}
    if(next.size>8*1024*1024){setFile(null);setError('Images must be 8 MB or smaller.');return;}
    setFile(next);
  };
  const submit=async(e:FormEvent)=>{
    e.preventDefault();setError('');
    if(!body.trim()&&!file&&!achievementKey){setError('Write a post, attach a photo, or choose an achievement.');return;}
    setBusy(true);
    const sb=createClient();
    let imagePath:string|null=null;
    if(file){
      const extension=file.type==='image/jpeg'?'jpg':file.type.split('/')[1];
      imagePath=`${profile.id}/posts/${crypto.randomUUID()}.${extension}`;
      const upload=await sb.storage.from('community-media').upload(imagePath,file,{contentType:file.type,upsert:false});
      if(upload.error){setBusy(false);setError('Photo upload failed. Try again.');return;}
    }
    const result=await createCommunityPost({body,image_path:imagePath,achievement_key:achievementKey||null});
    setBusy(false);
    if(!result.ok){
      if(imagePath)await sb.storage.from('community-media').remove([imagePath]);
      setError(result.error);return;
    }
    setBody('');setAchievementKey('');setFile(null);onPosted();toast('ok','Post shared');
  };
  return <form className="card space-y-3 p-4 sm:p-5" onSubmit={submit}>
    <div className="flex items-start gap-3"><CommunityAvatar person={{display_name:profile.display_name,avatar_url:profile.avatar_url}} size={44}/><Textarea aria-label="Write a community post" maxLength={3000} placeholder="Share something with the community..." value={body} onChange={e=>setBody(e.target.value)} className="min-h-20"/></div>
    {preview&&<div className="relative pl-14">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={preview} alt="Selected post preview" className="max-h-64 rounded-md object-contain"/>
      <button type="button" className="mt-1 text-xs text-danger" onClick={()=>setFile(null)}>Remove photo</button>
    </div>}
    {error&&<p role="alert" className="pl-14 text-sm text-danger">{error}</p>}
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/10 pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-line/15 px-3 text-xs hover:bg-line/5"><ImagePlus className="h-4 w-4 text-accent-strong"/>Photo<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={e=>{chooseImage(e.target.files?.[0]??null);e.currentTarget.value='';}}/></label>
        {achievements.length>0&&<select aria-label="Share an achievement" className="h-9 max-w-52 rounded-md border border-line/15 bg-surface px-2 text-xs" value={achievementKey} onChange={e=>setAchievementKey(e.target.value)}><option value="">Achievement (optional)</option>{achievements.map(a=><option key={a.key} value={a.key}>{a.title}</option>)}</select>}
      </div>
      <Button type="submit" variant="primary" size="sm" loading={busy}>Post</Button>
    </div>
    <p className="text-[11px] text-muted">Shared posts follow your profile visibility. Achievement drafts stay private until you choose to share them.</p>
  </form>;
}

export function Community({initialPostId,initialSection='posts',initialConversationId}:{initialPostId?:string;initialSection?:CommunitySection;initialConversationId?:string}) {
  const {profile:me}=useApp();
  const toast=useToast();
  const router=useRouter();
  const [section,setSection]=useState<CommunitySection>(initialSection);
  const [mode,setMode]=useState<FeedMode>('for-you');
  const [posts,setPosts]=useState<FeedItem[]>([]);
  const [loading,setLoading]=useState(true);
  const [feedError,setFeedError]=useState('');
  const [more,setMore]=useState(false);
  const [hasMore,setHasMore]=useState(false);
  const [drafts,setDrafts]=useState<FeedItem[]>([]);
  const postCount=useRef(0);

  useEffect(()=>setSection(initialSection),[initialSection]);

  const hydrate=useCallback(async(rows:CommunityPost[])=>{
    if(!rows.length)return [];
    const sb=createClient();
    const ids=[...new Set(rows.map(post=>post.author_id))];
    const postIds=rows.map(post=>post.id);
    const keys=[...new Set(rows.map(post=>post.achievement_key).filter((key):key is string=>!!key))];
    const [authors,likes,commentCounts,achievements]=await Promise.all([
      sb.from('community_profiles').select('user_id,username,display_name,avatar_url').in('user_id',ids),
      sb.from('community_likes').select('post_id,user_id').in('post_id',postIds),
      Promise.all(rows.map(async post=>{
        const result=await sb.from('community_comments').select('id',{count:'exact',head:true}).eq('post_id',post.id);
        return {postId:post.id,count:result.count,error:result.error};
      })),
      keys.length?sb.from('achievements').select('key,title,description,icon').in('key',keys):Promise.resolve({data:[],error:null}),
    ]);
    if(authors.error||likes.error||commentCounts.some(result=>result.error)||achievements.error)throw new Error('Could not load community post details.');
    const peopleById=new Map((authors.data??[]).map((p:Pick<CommunityProfile,'user_id'|'username'|'display_name'|'avatar_url'>)=>[p.user_id,p]));
    const achievementsByKey=new Map((achievements.data??[]).map((a:Achievement)=>[a.key,a]));
    const commentsByPost=new Map(commentCounts.map(result=>[result.postId,result.count??0]));
    const signed=await Promise.all(rows.map(async post=>{
      if(!post.image_path)return [post.id,null] as const;
      const result=await sb.storage.from('community-media').createSignedUrl(post.image_path,3600);
      if(result.error)throw new Error('A community photo could not be loaded.');
      return [post.id,result.data.signedUrl] as const;
    }));
    const imagesById=new Map(signed);
    return rows.map(post=>({
      post,author:peopleById.get(post.author_id)??null,
      achievement:post.achievement_key?achievementsByKey.get(post.achievement_key)??null:null,
      imageUrl:imagesById.get(post.id)??null,
      likeIds:(likes.data??[]).filter((like:{post_id:string})=>like.post_id===post.id).map((like:{user_id:string})=>like.user_id),
      commentsCount:commentsByPost.get(post.id)??0,
    }));
  },[]);

  const load=useCallback(async(reset:boolean)=>{
    if(reset){setLoading(true);setFeedError('');setHasMore(false);postCount.current=0;}else setMore(true);
    try{
      const sb=createClient();
      const offset=reset?0:postCount.current;
      let query=sb.from('community_posts').select('*').eq('status','published').order('created_at',{ascending:false}).range(offset,offset+PAGE_SIZE-1);
      if(mode==='network'){
        const {data:follows,error}=await sb.from('community_follows').select('followee_id').eq('follower_id',me.id);
        if(error)throw new Error('Could not load your Network feed.');
        const ids=(follows??[]).map((row:{followee_id:string})=>row.followee_id);
        if(!ids.length){if(reset)setPosts([]);setHasMore(false);postCount.current=0;return;}
        query=query.in('author_id',ids);
      }
      const {data,error}=await query;
      if(error)throw new Error('Could not load posts. Apply the community database migration if it has not been run.');
      let rows=(data??[]) as CommunityPost[];
      let linkedPost:CommunityPost|null=null;
      if(reset&&initialPostId&&!rows.some(post=>post.id===initialPostId)){
        const target=await sb.from('community_posts').select('*').eq('id',initialPostId).eq('status','published').maybeSingle();
        if(target.error)throw new Error('Could not load the shared post.');
        linkedPost=(target.data as CommunityPost|null)??null;
      }
      const items=await hydrate(linkedPost?[linkedPost,...rows]:rows);
      setPosts(current=>reset?items:[...current,...items]);
      postCount.current=reset?items.length:postCount.current+items.length;
      setHasMore(rows.length===PAGE_SIZE);
    }catch(error){const message=error instanceof Error?error.message:'Could not load community posts.';setFeedError(message);toast('error',message);}
    finally{setLoading(false);setMore(false);}
  },[mode,me.id,hydrate,toast,initialPostId]);

  const loadDrafts=useCallback(async()=>{
    const {data,error}=await createClient().from('community_posts').select('*').eq('author_id',me.id).eq('status','pending_approval').order('created_at',{ascending:false});
    if(error){toast('error','Could not load achievement drafts.');return;}
    try{setDrafts(await hydrate((data??[]) as CommunityPost[]));}
    catch(error){toast('error',error instanceof Error?error.message:'Could not load achievement drafts.');}
  },[me.id,hydrate,toast]);
  useEffect(()=>{load(true);},[load]);
  useEffect(()=>{loadDrafts();},[loadDrafts]);
  useEffect(()=>{
    if(initialPostId)document.getElementById(`post-${initialPostId}`)?.scrollIntoView({behavior:'smooth',block:'center'});
  },[posts,initialPostId]);

  const refresh=()=>{load(true);loadDrafts();};
  const sections: {id:CommunitySection;label:string;Icon?:typeof MessageCircle}[]=[
    {id:'posts',label:'Posts'},
    {id:'people',label:'People',Icon:Users},
    {id:'messages',label:'Messages',Icon:MessageCircle},
  ];
  const chooseSection=(next:CommunitySection)=>{
    setSection(next);
    const conversation=next==='messages'&&initialConversationId?`&conversation=${encodeURIComponent(initialConversationId)}`:'';
    router.replace(`/community?tab=${next}${conversation}`,{scroll:false});
  };
  return <div className={`mx-auto space-y-5 ${section==='messages'?'max-w-5xl':'max-w-3xl'}`}>
    <header className="card flex items-center justify-between gap-3 p-4 sm:px-5">
      <div className="min-w-0"><p className="eyebrow">MOMIN Community</p><h1 className="serif mt-1 text-3xl sm:text-4xl">Connect with intention.</h1></div>
    </header>
    <nav aria-label="Community sections" className="grid grid-cols-3 gap-1 rounded-xl border border-line/10 bg-surface p-1" role="tablist">
      {sections.map(({id,label,Icon})=><button key={id} id={`community-tab-${id}`} type="button" role="tab" aria-controls={`community-panel-${id}`} aria-selected={section===id} onClick={()=>chooseSection(id)} className={`flex min-h-11 items-center justify-center gap-2 rounded-lg px-2 text-sm font-medium transition-colors ${section===id?'bg-elevated text-accent-strong shadow-sm':'text-muted hover:bg-line/5 hover:text-fg'}`}>{Icon&&<Icon className="h-4 w-4"/>}{label}</button>)}
    </nav>
    {section==='people'?<div id="community-panel-people" role="tabpanel" aria-labelledby="community-tab-people"><CommunityPeople/></div>:section==='messages'?<div id="community-panel-messages" role="tabpanel" aria-labelledby="community-tab-messages"><CommunityMessages initialConversationId={initialConversationId} embedded/></div>:<div id="community-panel-posts" role="tabpanel" aria-labelledby="community-tab-posts" className="space-y-4">
      <Segmented label="Post feed" value={mode} onChange={setMode} options={[{value:'for-you',label:'For You'},{value:'network',label:'Network'}]}/>
      <PostComposer onPosted={refresh}/>
      {drafts.length>0&&<details className="card overflow-hidden">
        <summary className="group flex cursor-pointer list-none items-center justify-between gap-3 p-4 sm:px-5"><span className="text-sm font-medium">Achievement drafts</span><span className="flex items-center gap-2"><span className="rounded-full bg-line/8 px-2.5 py-1 text-xs text-muted">{drafts.length} awaiting your approval</span><ChevronDown className="h-4 w-4 text-muted transition-transform group-open:rotate-180"/></span></summary>
        <div className="space-y-3 border-t border-line/10 p-3 sm:p-4"><p className="text-xs text-muted">These stay private until you choose to share them.</p>{drafts.map(item=><CommunityPostCard key={item.post.id} item={item} meId={me.id} onRefresh={refresh}/>)}</div>
      </details>}
      {loading&&posts.length===0?<div className="card p-6 text-sm text-muted">Loading posts…</div>:feedError&&posts.length===0?<div className="card space-y-3 p-6 text-center"><p role="alert" className="text-sm text-danger">{feedError}</p><Button onClick={()=>load(true)}>Retry</Button></div>:posts.length===0?<div className="card p-8 text-center"><Users className="mx-auto h-7 w-7 text-muted"/><h2 className="serif mt-3 text-xl">{mode==='network'?'Your Network is just getting started':'No posts to show yet'}</h2><p className="mt-1 text-sm text-muted">{mode==='network'?'Follow people in the People section to see their posts here.':'Be the first to share something with your community.'}</p>{mode==='network'&&<Button className="mt-4" onClick={()=>chooseSection('people')}>Discover people</Button>}</div>:
        <div className="space-y-3">{posts.map(item=><CommunityPostCard key={item.post.id} item={item} meId={me.id} onRefresh={refresh}/>)}</div>}
      {hasMore&&<div className="flex justify-center"><Button loading={more} onClick={()=>load(false)}>Load more</Button></div>}
    </div>}
  </div>;
}
