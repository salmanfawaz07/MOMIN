import { CommunityMessages } from '@/components/community-messages';

export default function MessagesPage({searchParams}:{searchParams:{conversation?:string}}) {
  return <CommunityMessages initialConversationId={searchParams.conversation}/>;
}
