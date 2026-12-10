import { Community } from '@/components/community';

export default async function CommunityPage({searchParams}:{searchParams:Promise<{post?:string;tab?:string;conversation?:string}>}) {
  const query=await searchParams;
  const initialSection=query.tab==='people'?'people':query.tab==='messages'?'messages':'posts';
  return <Community initialPostId={query.post} initialSection={initialSection} initialConversationId={query.conversation}/>;
}
