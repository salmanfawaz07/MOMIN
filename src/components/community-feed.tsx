'use client';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { Heart, MessageCircle, MoreHorizontal, Pencil, Share2, Trash2 } from 'lucide-react';
import { addCommunityComment, deleteCommunityComment, deleteCommunityPost, editCommunityComment, editCommunityPost, reportCommunityItem, reviewAchievementPost, toggleCommunityLike, setCommunityBlock } from '@/app/actions';
import { createClient } from '@/lib/supabase/client';
import type { CommunityComment, CommunityPost, CommunityProfile } from '@/lib/types';
import { Button, ConfirmDialog, Dialog, Input, Textarea, useToast } from './ui';

type PublicPerson = Pick<CommunityProfile,'user_id'|'username'|'display_name'|'avatar_url'>;
type Achievement = { key:string; title:string; description:string; icon:string };
export type FeedItem = {
  post:CommunityPost;
  author:PublicPerson|null;
  achievement:Achievement|null;
  imageUrl:string|null;
  likeIds:string[];
  commentsCount:number;
};

export function CommunityAvatar({person,size=42}:{person:Pick<PublicPerson,'display_name'|'avatar_url'>;size?:number}) {
  const initials=person.display_name.trim().split(/\s+/).slice(0,2).map(part=>part[0]?.toUpperCase()??'').join('')||'M';
  return person.avatar_url
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={person.avatar_url} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{width:size,height:size}} />
    : <span aria-hidden className="flex shrink-0 items-center justify-center rounded-full border border-line/15 bg-elevated text-xs font-semibold" style={{width:size,height:size}}>{initials}</span>;
}

export function ReportDialog({type,id,onClose}:{type:'profile'|'post'|'comment'|'message';id:string;onClose:()=>void}) {
  const toast=useToast();
  const [reason,setReason]=useState('Spam');
  const [details,setDetails]=useState('');
  const [busy,setBusy]=useState(false);
  const submit=async(e:FormEvent)=>{
    e.preventDefault();setBusy(true);
    const result=await reportCommunityItem({target_type:type,target_id:id,reason,details});
    setBusy(false);
    if(!result.ok){toast('error',result.error);return;}
    toast('ok','Report submitted for review');onClose();
  };
  return <Dialog open title="Report content" onClose={onClose}>
    <form className="space-y-4" onSubmit={submit}>
      <label className="block space-y-1.5 text-sm"><span>Reason</span><select className="h-10 w-full rounded-md border border-line/15 bg-surface px-3" value={reason} onChange={e=>setReason(e.target.value)}>{['Spam','Harassment','Hate or abuse','Inappropriate content','Other'].map(r=><option key={r}>{r}</option>)}</select></label>
      <label className="block space-y-1.5 text-sm"><span>Details (optional)</span><Textarea maxLength={1000} value={details} onChange={e=>setDetails(e.target.value)} /></label>
      <div className="flex justify-end gap-2"><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="danger" loading={busy}>Submit report</Button></div>
    </form>
  </Dialog>;
}

export function CommunityPostCard({item,meId,onRefresh}:{item:FeedItem;meId:string;onRefresh:()=>void}) {
  const toast=useToast();
  const {post,author,achievement}=item;
  const [liked,setLiked]=useState(item.likeIds.includes(meId));
  const [likeCount,setLikeCount]=useState(item.likeIds.length);
  const [commentsOpen,setCommentsOpen]=useState(false);
  const [comments,setComments]=useState<(CommunityComment&{person:PublicPerson|null})[]|null>(null);
  const [comment,setComment]=useState('');
  const [commentBusy,setCommentBusy]=useState(false);
  const [editing,setEditing]=useState(false);
  const [editBody,setEditBody]=useState(post.body);
  const [expanded,setExpanded]=useState(false);
  const [editingCommentId,setEditingCommentId]=useState<string|null>(null);
  const [editCommentBody,setEditCommentBody]=useState('');
  const [commentEditBusy,setCommentEditBusy]=useState(false);
  const [deleteOpen,setDeleteOpen]=useState(false);
  const [blockOpen,setBlockOpen]=useState(false);
  const [reportOpen,setReportOpen]=useState(false);
  const [busy,setBusy]=useState(false);
  useEffect(()=>{setLiked(item.likeIds.includes(meId));setLikeCount(item.likeIds.length);},[item.likeIds,meId]);

  const loadComments=async()=>{
    const sb=createClient();
    const {data,error}=await sb.from('community_comments').select('id,post_id,author_id,body,created_at').eq('post_id',post.id).order('created_at');
    if(error){toast('error','Could not load comments.');return;}
    const rows=(data??[]) as CommunityComment[];
    const ids=[...new Set(rows.map(row=>row.author_id))];
    const people=ids.length?await sb.from('community_profiles').select('user_id,username,display_name,avatar_url').in('user_id',ids):{data:[],error:null};
    if(people.error){toast('error','Could not load comment authors.');return;}
    const byId=new Map((people.data??[]).map((person:PublicPerson)=>[person.user_id,person]));
    setComments(rows.map(row=>({...row,person:byId.get(row.author_id)??null})));
  };
  const toggleComments=async()=>{
    const next=!commentsOpen;setCommentsOpen(next);
    if(next&&comments===null)await loadComments();
  };
  const sendComment=async(e:FormEvent)=>{
    e.preventDefault();if(!comment.trim())return;
    setCommentBusy(true);const result=await addCommunityComment(post.id,comment);setCommentBusy(false);
    if(!result.ok){toast('error',result.error);return;}
    setComment('');await loadComments();onRefresh();
  };
  const saveComment=async(e:FormEvent,commentId:string)=>{
    e.preventDefault();if(!editCommentBody.trim())return;
    setCommentEditBusy(true);const result=await editCommunityComment(commentId,editCommentBody);setCommentEditBusy(false);
    if(!result.ok){toast('error',result.error);return;}
    setEditingCommentId(null);setEditCommentBody('');await loadComments();onRefresh();toast('ok','Comment updated');
  };
  const toggleLike=async()=>{
    const next=!liked;setLiked(next);setLikeCount(count=>Math.max(0,count+(next?1:-1)));
    const result=await toggleCommunityLike(post.id,next);
    if(!result.ok){setLiked(!next);setLikeCount(count=>Math.max(0,count+(next?-1:1)));toast('error',result.error);}
  };
  const saveEdit=async()=>{
    setBusy(true);const result=await editCommunityPost(post.id,editBody);setBusy(false);
    if(!result.ok){toast('error',result.error);return;}
    setEditing(false);onRefresh();toast('ok','Post updated');
  };
  const remove=async()=>{
    setBusy(true);const result=await deleteCommunityPost(post.id);setBusy(false);
    if(!result.ok){toast('error',result.error);return;}
    setDeleteOpen(false);onRefresh();toast('ok','Post deleted');
  };
  const block=async()=>{
    if(!author)return;
    setBusy(true);const result=await setCommunityBlock(author.user_id,true);setBusy(false);
    if(!result.ok){toast('error',result.error);return;}
    setBlockOpen(false);onRefresh();toast('ok','User blocked');
  };
  const share=async()=>{
    const url=`${window.location.origin}/community?post=${post.id}#post-${post.id}`;
    try {
      if(navigator.share)await navigator.share({title:author?.display_name??'MOMIN Community',url});
      else {await navigator.clipboard.writeText(url);toast('ok','Post link copied');}
    } catch (error) {
      if(error instanceof Error&&error.name==='AbortError')return;
      toast('error','Could not share this post.');
    }
  };
  const publishAchievement=async(approved:boolean)=>{
    setBusy(true);const result=await reviewAchievementPost(post.id,approved);setBusy(false);
    if(!result.ok){toast('error',result.error);return;}
    onRefresh();toast('ok',approved?'Achievement shared':'Achievement draft dismissed');
  };
  const posted=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(new Date(post.created_at));
  return <article id={`post-${post.id}`} className="card min-w-0 p-4 sm:p-5">
    {post.status==='pending_approval'&&<div className="mb-4 rounded-md border border-accent-strong/20 bg-accent-strong/5 p-3">
      <p className="text-sm font-medium">Achievement ready to share</p><p className="mt-1 text-xs text-muted">This draft is private. Approve it before it appears in the feed.</p>
      <div className="mt-3 flex gap-2"><Button size="sm" variant="primary" loading={busy} onClick={()=>publishAchievement(true)}>Share achievement</Button><Button size="sm" disabled={busy} onClick={()=>publishAchievement(false)}>Dismiss</Button></div>
    </div>}
    <header className="flex items-start gap-3">
      {author&&<Link href={`/community/u/${author.username}`} aria-label={`View ${author.display_name}'s profile`}><CommunityAvatar person={author}/></Link>}
      <div className="min-w-0 flex-1">
        {author?<Link href={`/community/u/${author.username}`} className="truncate text-sm font-semibold hover:text-accent-strong">{author.display_name}</Link>:<p className="text-sm font-medium">MOMIN member</p>}
        {author&&<p className="text-xs text-muted">@{author.username}</p>}
        <time className="text-xs text-muted" dateTime={post.created_at}>{posted}</time>
      </div>
      <details className="relative">
        <summary aria-label="Post options" className="cursor-pointer list-none rounded-md p-2 text-muted hover:bg-line/5"><MoreHorizontal className="h-5 w-5"/></summary>
        <div className="absolute right-0 z-10 mt-1 min-w-40 rounded-md border border-line/15 bg-surface p-1 shadow-soft">
          {post.author_id===meId?<><button className="block w-full rounded px-3 py-2 text-left text-sm hover:bg-line/5" onClick={()=>{setEditing(true);setEditBody(post.body);}}>Edit post</button><button className="block w-full rounded px-3 py-2 text-left text-sm text-danger hover:bg-danger/5" onClick={()=>setDeleteOpen(true)}>Delete post</button></>:<>
            {author&&<button className="block w-full rounded px-3 py-2 text-left text-sm hover:bg-line/5" onClick={()=>setBlockOpen(true)}>Block {author.display_name}</button>}
            <button className="block w-full rounded px-3 py-2 text-left text-sm hover:bg-line/5" onClick={()=>setReportOpen(true)}>Report post</button>
          </>}
        </div>
      </details>
    </header>
    {post.post_type==='achievement'&&achievement&&<div className="mt-4 rounded-lg border border-accent-strong/20 bg-accent-strong/5 p-4">
      <p className="eyebrow">MOMIN achievement</p><h3 className="serif mt-1 text-xl">{achievement.title}</h3><p className="mt-1 text-sm text-muted">{achievement.description}</p>
    </div>}
    {editing?<div className="mt-4 space-y-2"><Textarea maxLength={3000} value={editBody} onChange={e=>setEditBody(e.target.value)}/><div className="flex justify-end gap-2"><Button size="sm" onClick={()=>setEditing(false)}>Cancel</Button><Button size="sm" variant="primary" loading={busy} onClick={saveEdit}>Save changes</Button></div></div>:post.body&&<><p className={`mt-4 whitespace-pre-wrap break-words text-sm leading-7 ${post.body.length>420&&!expanded?'line-clamp-6':''}`}>{post.body}</p>{post.body.length>420&&<button type="button" className="mt-1 text-xs font-medium text-accent-strong hover:underline" onClick={()=>setExpanded(value=>!value)}>{expanded?'Show less':'Read more'}</button>}</>}
    {item.imageUrl&&<a href={item.imageUrl} target="_blank" rel="noreferrer" className="mt-4 block">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={item.imageUrl} alt="Shared community post" className="max-h-[520px] w-full rounded-md border border-line/10 object-contain" />
    </a>}
    {post.status==='published'&&<div className="mt-4 flex items-center justify-between border-t border-line/10 pt-2">
      <span className="text-xs text-muted">{likeCount} {likeCount===1?'like':'likes'} · {item.commentsCount} {item.commentsCount===1?'comment':'comments'}</span>
      <button onClick={share} className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs text-muted hover:text-fg"><Share2 className="h-3.5 w-3.5"/>Share</button>
    </div>}
    {post.status==='published'&&<div className="mt-1 grid grid-cols-2 border-t border-line/10 pt-2">
      <button onClick={toggleLike} className={`inline-flex items-center justify-center gap-2 rounded-md py-2 text-sm ${liked?'text-accent-strong':'text-muted hover:bg-line/5'}`}><Heart className={`h-4 w-4 ${liked?'fill-current':''}`}/>{liked?'Liked':'Like'}</button>
      <button onClick={toggleComments} className="inline-flex items-center justify-center gap-2 rounded-md py-2 text-sm text-muted hover:bg-line/5"><MessageCircle className="h-4 w-4"/>Comment</button>
    </div>}
    {commentsOpen&&<section className="mt-3 space-y-3 border-t border-line/10 pt-3" aria-label="Post comments">
      {comments===null?<p className="text-sm text-muted">Loading comments…</p>:comments.length===0?<p className="text-sm text-muted">No comments yet.</p>:comments.map(row=><div key={row.id} className="flex items-start gap-2">
        {row.person&&<CommunityAvatar person={row.person} size={30}/>}
        <div className="min-w-0 flex-1 rounded-md bg-line/5 px-3 py-2">
          {row.person?<Link href={`/community/u/${row.person.username}`} className="text-xs font-semibold hover:text-accent-strong">{row.person.display_name}</Link>:<p className="text-xs font-medium">MOMIN member</p>}
          {editingCommentId===row.id?<form className="mt-2 space-y-2" onSubmit={event=>saveComment(event,row.id)}><Textarea aria-label="Edit comment" maxLength={2000} value={editCommentBody} onChange={event=>setEditCommentBody(event.target.value)} className="min-h-16"/><div className="flex justify-end gap-2"><Button size="sm" onClick={()=>{setEditingCommentId(null);setEditCommentBody('');}}>Cancel</Button><Button type="submit" size="sm" variant="primary" loading={commentEditBusy} disabled={!editCommentBody.trim()}>Save</Button></div></form>:<p className="whitespace-pre-wrap break-words text-sm leading-6">{row.body}</p>}
          <time className="text-[10px] text-muted" dateTime={row.created_at}>{new Intl.DateTimeFormat(undefined,{dateStyle:'short',timeStyle:'short'}).format(new Date(row.created_at))}</time>
        </div>
        {row.author_id===meId&&<div className="flex shrink-0 gap-1">
          {editingCommentId!==row.id&&<button type="button" aria-label="Edit comment" className="rounded-md p-1.5 text-muted hover:bg-line/5 hover:text-fg" onClick={()=>{setEditingCommentId(row.id);setEditCommentBody(row.body);}}><Pencil className="h-3.5 w-3.5"/></button>}
          <button type="button" aria-label="Delete comment" className="rounded-md p-1.5 text-muted hover:bg-danger/10 hover:text-danger" onClick={async()=>{const result=await deleteCommunityComment(row.id);if(!result.ok){toast('error',result.error);return;}await loadComments();onRefresh();}}><Trash2 className="h-3.5 w-3.5"/></button>
        </div>}
      </div>)}
      <form className="flex gap-2" onSubmit={sendComment}><Input aria-label="Write a comment" placeholder="Write a comment…" maxLength={2000} value={comment} onChange={e=>setComment(e.target.value)}/><Button type="submit" size="sm" loading={commentBusy} disabled={!comment.trim()}>Send</Button></form>
    </section>}
    <ConfirmDialog open={deleteOpen} onClose={()=>setDeleteOpen(false)} onConfirm={remove} loading={busy} danger title="Delete post" confirmLabel="Delete" message="Delete this post and its comments? This cannot be undone."/>
    <ConfirmDialog open={blockOpen} onClose={()=>setBlockOpen(false)} onConfirm={block} loading={busy} danger title="Block user" confirmLabel="Block" message={`Block ${author?.display_name ?? 'this user'}? Their community content and messages will be hidden from you.`}/>
    {reportOpen&&<ReportDialog type="post" id={post.id} onClose={()=>setReportOpen(false)}/>}
  </article>;
}
