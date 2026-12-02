import { notFound } from 'next/navigation';
import { CommunityPublicProfile } from '@/components/community-profile';
import { createClient } from '@/lib/supabase/server';
import type { CommunityProfile } from '@/lib/types';

export default async function PublicCommunityProfilePage({params}:{params:{username:string}}) {
  const sb=await createClient();
  const {data,error}=await sb.from('community_profiles').select('*').eq('username',params.username.toLowerCase()).maybeSingle();
  if(error)throw new Error('Could not load this community profile.');
  if(!data)notFound();
  return <CommunityPublicProfile profile={data as CommunityProfile}/>;
}
