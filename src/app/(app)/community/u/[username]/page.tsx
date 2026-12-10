import { notFound } from 'next/navigation';
import { CommunityPublicProfile } from '@/components/community-profile';
import { createClient } from '@/lib/supabase/server';
import type { CommunityProfile } from '@/lib/types';

export default async function PublicCommunityProfilePage({params}:{params:Promise<{username:string}>}) {
  const {username}=await params;
  const sb=await createClient();
  const {data,error}=await sb.from('community_profiles')
    .select('user_id,username,display_name,avatar_url,bio,visibility,show_posts,show_achievements,created_at')
    .eq('username',username.toLowerCase()).maybeSingle();
  if(error)throw new Error('Could not load this community profile.');
  if(!data)notFound();
  return <CommunityPublicProfile profile={data as CommunityProfile}/>;
}
