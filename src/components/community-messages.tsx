'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ImagePlus, MessageCircle, Send, ShieldBan } from 'lucide-react';
import { markCommunityConversationRead, sendCommunityMessage, setCommunityBlock } from '@/app/actions';
import { useApp } from '@/components/data';
import { createClient } from '@/lib/supabase/client';
import type { CommunityMessage, CommunityProfile } from '@/lib/types';
import { Button, ConfirmDialog, Input, useToast } from './ui';
import { CommunityAvatar, ReportDialog } from './community-feed';

type Conversation={id:string;user_a:string;user_b:string;updated_at:string;other:Pick<CommunityProfile,'user_id'|'username'|'display_name'|'avatar_url'>;unread:number;preview:string;lastMessageAt:string};
type DisplayMessage=CommunityMessage&{imageUrl:string|null};

function messageTimeLabel(value:string) {
  const date=new Date(value);
  const now=new Date();
  return date.toDateString()===now.toDateString()
    ?new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit'}).format(date)
    :new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric'}).format(date);
}

export function CommunityMessages({initialConversationId,embedded=false}:{initialConversationId?:string;embedded?:boolean}) {
  const {profile:me}=useApp();
  const toast=useToast();
  const router=useRouter();
  const [conversations,setConversations]=useState<Conversation[]>([]);
  const [selectedId,setSelectedId]=useState<string|null>(initialConversationId??null);
  const [messages,setMessages]=useState<DisplayMessage[]>([]);
  const [loadingList,setLoadingList]=useState(true);
  const [loadingMessages,setLoadingMessages]=useState(false);
  const [listError,setListError]=useState('');
  const [messageError,setMessageError]=useState('');
  const [search,setSearch]=useState('');
  const [body,setBody]=useState('');
  const [file,setFile]=useState<File|null>(null);
  const [busy,setBusy]=useState(false);
  const [blockOpen,setBlockOpen]=useState(false);
  const [reportOpen,setReportOpen]=useState(false);
  const [reportedMessageId,setReportedMessageId]=useState<string|null>(null);
  const tail=useRef<HTMLDivElement>(null);
  const messageLoadSequence=useRef(0);

  const loadConversations=useCallback(async()=>{
    setListError('');
    const sb=createClient();
    const [left,right]=await Promise.all([
      sb.from('community_conversations').select('id,user_a,user_b,updated_at').eq('user_a',me.id),
      sb.from('community_conversations').select('id,user_a,user_b,updated_at').eq('user_b',me.id),
    ]);
    if(left.error||right.error){setLoadingList(false);setListError('Could not load messages. Please try again.');toast('error','Could not load messages. Please try again.');return;}
    const rows=[...(left.data??[]),...(right.data??[])].sort((a,b)=>b.updated_at.localeCompare(a.updated_at));
    if(!rows.length){setConversations([]);setLoadingList(false);return;}
    const ids=rows.map(c=>c.id),otherIds=rows.map(c=>c.user_a===me.id?c.user_b:c.user_a);
    const [people,unreadCounts,lastMessages]=await Promise.all([
      sb.from('community_profiles').select('user_id,username,display_name,avatar_url').in('user_id',otherIds),
      Promise.all(rows.map(async row=>{
        const result=await sb.from('community_messages').select('id',{count:'exact',head:true}).eq('conversation_id',row.id).neq('sender_id',me.id).is('read_at',null);
        return {conversationId:row.id,count:result.count,error:result.error};
      })),
      sb.from('community_messages').select('conversation_id,body,image_path,created_at').in('conversation_id',ids).order('created_at',{ascending:false}).range(0,999),
    ]);
    if(people.error||lastMessages.error||unreadCounts.some(result=>result.error)){setLoadingList(false);setListError('Could not load conversation details.');toast('error','Could not load conversation details.');return;}
    const peopleById=new Map((people.data??[]).map((p:Pick<CommunityProfile,'user_id'|'username'|'display_name'|'avatar_url'>)=>[p.user_id,p]));
    const unreadByConversation=new Map(unreadCounts.map(result=>[result.conversationId,result.count??0]));
    const latest=new Map<string,{body:string;image_path:string|null;created_at:string}>();
    for(const message of lastMessages.data??[])if(!latest.has(message.conversation_id))latest.set(message.conversation_id,message);
    setConversations(rows.flatMap(row=>{
      const otherId=row.user_a===me.id?row.user_b:row.user_a;
      const person=peopleById.get(otherId);
      if(!person)return[];
      const preview=latest.get(row.id);
      return [{...row,other:person,unread:unreadByConversation.get(row.id)??0,preview:preview?.body|| (preview?.image_path?'Photo':'No messages yet'),lastMessageAt:preview?.created_at??row.updated_at}];
    }));
    setLoadingList(false);
  },[me.id,toast]);

  const loadMessages=useCallback(async(conversationId:string)=>{
    const request=++messageLoadSequence.current;
    setLoadingMessages(true);setMessageError('');
    const sb=createClient();
    const {data,error}=await sb.from('community_messages').select('id,conversation_id,sender_id,body,image_path,created_at,read_at').eq('conversation_id',conversationId).order('created_at',{ascending:false}).range(0,199);
    if(request!==messageLoadSequence.current)return;
    if(error){setLoadingMessages(false);setMessageError('Could not load this conversation.');toast('error','Could not load this conversation.');return;}
    const rows=(data??[]) as CommunityMessage[];
    const output=await Promise.all(rows.reverse().map(async message=>{
      if(!message.image_path)return {...message,imageUrl:null};
      const result=await sb.storage.from('community-media').createSignedUrl(message.image_path,3600);
      if(result.error){toast('error','A message image could not be loaded.');return {...message,imageUrl:null};}
      return {...message,imageUrl:result.data.signedUrl};
    }));
    if(request!==messageLoadSequence.current)return;
    setMessages(output);setLoadingMessages(false);
    const readResult=await markCommunityConversationRead(conversationId);
    if(request!==messageLoadSequence.current)return;
    if(!readResult.ok)toast('error',readResult.error);
    await loadConversations();
  },[loadConversations,toast]);

  useEffect(()=>{loadConversations();},[loadConversations]);
  useEffect(()=>{
    if(!initialConversationId||!conversations.some(c=>c.id===initialConversationId))return;
    setSelectedId(initialConversationId);
  },[initialConversationId,conversations]);
  useEffect(()=>{
    if(!selectedId){messageLoadSequence.current+=1;return;}
    loadMessages(selectedId);
    const sb=createClient();
    const channel=sb.channel(`community-messages:${selectedId}`).on('postgres_changes',{
      event:'*',schema:'public',table:'community_messages',filter:`conversation_id=eq.${selectedId}`,
    },()=>{loadMessages(selectedId);}).subscribe((status,error)=>{
      if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')toast('error','Live message updates disconnected. Retry by reopening the conversation.');
      if(error)toast('error','Live messages could not connect.');
    });
    return()=>{messageLoadSequence.current+=1;void sb.removeChannel(channel);};
  },[selectedId,loadMessages,toast]);
  useEffect(()=>{tail.current?.scrollIntoView({behavior:'smooth',block:'end'});},[messages]);

  const active=useMemo(()=>conversations.find(c=>c.id===selectedId)??null,[conversations,selectedId]);
  const visibleConversations=useMemo(()=>{
    const text=search.trim().toLowerCase();
    return text?conversations.filter(c=>c.other.display_name.toLowerCase().includes(text)||c.other.username.toLowerCase().includes(text)):conversations;
  },[conversations,search]);
  const send=async(e:FormEvent)=>{
    e.preventDefault();if(!selectedId||(!body.trim()&&!file))return;
    setBusy(true);
    const sb=createClient();
    let imagePath:string|null=null;
    if(file){
      const ext=file.type==='image/jpeg'?'jpg':file.type.split('/')[1];
      imagePath=`${me.id}/messages/${crypto.randomUUID()}.${ext}`;
      const upload=await sb.storage.from('community-media').upload(imagePath,file,{contentType:file.type,upsert:false});
      if(upload.error){setBusy(false);toast('error','Image upload failed. Try again.');return;}
    }
    const result=await sendCommunityMessage({conversation_id:selectedId,body,image_path:imagePath});
    setBusy(false);
    if(!result.ok){if(imagePath)await sb.storage.from('community-media').remove([imagePath]);toast('error',result.error);return;}
    setBody('');setFile(null);await loadMessages(selectedId);
  };
  const block=async()=>{
    if(!active)return;
    setBusy(true);const result=await setCommunityBlock(active.other.user_id,true);setBusy(false);
    if(!result.ok){toast('error',result.error);return;}
    setBlockOpen(false);setSelectedId(null);router.replace('/community?tab=messages');await loadConversations();toast('ok','User blocked');
  };
  const chooseImage=(selected:File|null)=>{
    if(!selected){setFile(null);return;}
    if(!['image/jpeg','image/png','image/webp'].includes(selected.type)){toast('error','Choose a JPEG, PNG, or WebP image.');return;}
    if(selected.size>8*1024*1024){toast('error','Images must be 8 MB or smaller.');return;}
    setFile(selected);
  };

  return <div className={`mx-auto max-w-5xl ${selectedId?'fixed inset-0 z-40 flex h-dvh w-full max-w-none flex-col bg-bg md:static md:h-[65vh] md:max-w-5xl md:bg-transparent':''}`}>
    {!embedded&&<header className="mb-5 flex items-center justify-between"><div><p className="eyebrow">Community</p><h1 className="serif mt-1 text-3xl">Messages</h1></div><Link href="/community" className="text-sm text-accent-strong hover:underline">Back to Community</Link></header>}
    <div className={`card grid min-h-[65vh] overflow-hidden md:grid-cols-[280px_minmax(0,1fr)] ${selectedId?'min-h-0 flex-1 grid-rows-1 rounded-none border-0 md:min-h-0 md:rounded-2xl md:border':''}`}>
      <aside className={`${selectedId?'hidden md:block':''} border-b border-line/10 md:border-b-0 md:border-r`}>
        <div className="space-y-3 border-b border-line/10 p-4"><h2 className="font-medium">Conversations</h2><Input aria-label="Search conversations" placeholder="Search conversations" value={search} onChange={event=>setSearch(event.target.value)} /></div>
        {loadingList?<p className="p-4 text-sm text-muted">Loading conversations…</p>:listError?<div className="space-y-2 p-4"><p role="alert" className="text-sm text-danger">{listError}</p><Button size="sm" onClick={()=>loadConversations()}>Retry</Button></div>:conversations.length===0?<p className="p-4 text-sm text-muted">No conversations yet. Message someone from People.</p>:visibleConversations.length===0?<p className="p-4 text-sm text-muted">No conversations match that search.</p>:<ul className="max-h-[65vh] overflow-y-auto">{visibleConversations.map(c=><li key={c.id}><button onClick={()=>{setSelectedId(c.id);router.replace(`/community?tab=messages&conversation=${c.id}`);}} className={`flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-line/5 ${selectedId===c.id?'bg-line/5':''}`}>
          <CommunityAvatar person={c.other} size={44}/><span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2"><span className="block truncate text-sm font-medium">{c.other.display_name}</span><time className="shrink-0 text-[10px] text-muted" dateTime={c.lastMessageAt}>{messageTimeLabel(c.lastMessageAt)}</time></span><span className="block truncate text-xs text-muted">{c.preview}</span></span>{c.unread>0&&<span aria-label={`${c.unread} unread messages`} className="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[10px] text-accent-ink">{c.unread}</span>}
        </button></li>)}</ul>}
      </aside>
      <section className={`relative ${selectedId?'flex':'hidden md:flex'} min-h-0 min-w-0 flex-col`}>
        {!active?<div className="flex flex-1 flex-col items-center justify-center p-8 text-center">{selectedId&&<button className="absolute left-3 top-3 rounded-md p-2 text-muted hover:bg-line/5 md:hidden" aria-label="Back to conversations" onClick={()=>{setSelectedId(null);router.replace('/community?tab=messages');}}><ArrowLeft className="h-5 w-5"/></button>}<MessageCircle className="h-8 w-8 text-muted"/><p className="mt-3 text-sm text-muted">{selectedId&&loadingList?'Loading conversation…':selectedId?'This conversation is unavailable.':'Choose a conversation to start messaging.'}</p></div>:<>
          <header className="flex items-center gap-3 border-b border-line/10 p-4">
            <button className="rounded-md p-1 text-muted md:hidden" aria-label="Back to conversations" onClick={()=>{setSelectedId(null);router.replace('/community?tab=messages');}}><ArrowLeft className="h-5 w-5"/></button>
            <Link href={`/community/u/${active.other.username}`} className="flex min-w-0 flex-1 items-center gap-3"><CommunityAvatar person={active.other}/><span><span className="block font-medium">{active.other.display_name}</span><span className="text-xs text-muted">@{active.other.username}</span></span></Link>
            <details className="relative"><summary aria-label="Message privacy options" className="cursor-pointer list-none rounded p-2 text-muted"><ShieldBan className="h-4 w-4"/></summary><div className="absolute right-0 z-10 mt-1 min-w-36 rounded-md border border-line/15 bg-surface p-1 shadow-soft"><button className="w-full rounded px-3 py-2 text-left text-sm hover:bg-line/5" onClick={()=>setReportOpen(true)}>Report user</button><button className="w-full rounded px-3 py-2 text-left text-sm text-danger hover:bg-danger/5" onClick={()=>setBlockOpen(true)}>Block user</button></div></details>
          </header>
          <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
            {loadingMessages?<p className="text-center text-sm text-muted">Loading messages…</p>:messageError?<div className="space-y-2 text-center"><p role="alert" className="text-sm text-danger">{messageError}</p><Button size="sm" onClick={()=>loadMessages(active.id)}>Retry</Button></div>:messages.length===0?<p className="pt-8 text-center text-sm text-muted">This is the beginning of your conversation.</p>:messages.map(message=><div key={message.id} className={`group flex items-end gap-2 ${message.sender_id===me.id?'justify-end':'justify-start'}`}>
              {message.sender_id!==me.id&&<button aria-label="Report message" className="text-[10px] text-muted sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100" onClick={()=>setReportedMessageId(message.id)}>Report</button>}
              <article className={`max-w-[85%] rounded-lg px-3 py-2 ${message.sender_id===me.id?'bg-accent text-accent-ink':'bg-line/8'}`}>
                {message.body&&<p className="whitespace-pre-wrap break-words text-sm">{message.body}</p>}
                {message.imageUrl&&
                  // eslint-disable-next-line @next/next/no-img-element
                  <a href={message.imageUrl} target="_blank" rel="noreferrer"><img src={message.imageUrl} alt="Image in message" className="mt-1 max-h-72 rounded object-contain"/></a>}
                <p className={`mt-1 text-right text-[10px] ${message.sender_id===me.id?'opacity-70':'text-muted'}`}><time dateTime={message.created_at}>{new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit'}).format(new Date(message.created_at))}</time>{message.sender_id===me.id&&message.read_at?' · Seen':''}</p>
              </article>
            </div>)}
            <div ref={tail}/>
          </div>
          <form onSubmit={send} className="border-t border-line/10 p-3">
            {file&&<p className="mb-2 text-xs text-muted">{file.name} <button type="button" className="ml-2 text-danger" onClick={()=>setFile(null)}>Remove</button></p>}
            <div className="flex items-center gap-2"><label aria-label="Attach an image" className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-line/5"><ImagePlus className="h-5 w-5"/><input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={e=>chooseImage(e.target.files?.[0]??null)}/></label><Input aria-label="Message" maxLength={5000} placeholder="Write a message…" value={body} onChange={e=>setBody(e.target.value)}/><Button type="submit" variant="primary" loading={busy} disabled={!body.trim()&&!file} aria-label="Send message"><Send className="h-4 w-4"/></Button></div>
          </form>
        </>}
      </section>
    </div>
    {active&&reportOpen&&<ReportDialog type="profile" id={active.other.user_id} onClose={()=>setReportOpen(false)}/>}
    {reportedMessageId&&<ReportDialog type="message" id={reportedMessageId} onClose={()=>setReportedMessageId(null)}/>}
    <ConfirmDialog open={blockOpen} onClose={()=>setBlockOpen(false)} onConfirm={block} loading={busy} danger title="Block user" confirmLabel="Block" message={`Block ${active?.other.display_name??'this user'}? They will no longer be able to message you.`}/>
  </div>;
}
