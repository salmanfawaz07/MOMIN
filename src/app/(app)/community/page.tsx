import { Community } from '@/components/community';

export default function CommunityPage({searchParams}:{searchParams:{post?:string}}) {
  return <Community initialPostId={searchParams.post}/>;
}
