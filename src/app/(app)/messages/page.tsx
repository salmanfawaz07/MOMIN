import { redirect } from 'next/navigation';

export default async function MessagesPage({searchParams}:{searchParams:Promise<{conversation?:string}>}) {
  const params=await searchParams;
  const query=params.conversation?`&conversation=${encodeURIComponent(params.conversation)}`:'';
  redirect(`/community?tab=messages${query}`);
}
