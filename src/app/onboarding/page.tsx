import { redirect } from 'next/navigation';
import { Onboarding } from '@/components/onboarding';
import { createClient } from '@/lib/supabase/server';

export default async function Page({ searchParams }: { searchParams: { repair?: string } }) {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect('/login');
  await sb.rpc('ensure_profile');
  const { data: p, error: profileError } = await sb.from('profiles').select('display_name, onboarded, week_start, theme').eq('id', user.id).maybeSingle();
  if (profileError) throw new Error(`Could not load onboarding profile: ${profileError.message}`);
  const { data: prayer } = await sb.from('prayer_preferences').select('latitude,longitude').eq('user_id', user.id).maybeSingle();
  const { data: community, error: communityError } = await sb.from('community_profiles').select('username,bio').eq('user_id', user.id).maybeSingle();
  if (communityError) throw new Error(`Could not load community profile: ${communityError.message}`);
  if (p?.onboarded && !searchParams.repair && prayer?.latitude != null && prayer?.longitude != null) redirect('/home');
  return <Onboarding initialName={p?.display_name ?? ''} initialUsername={community?.username ?? ''} initialBio={community?.bio ?? ''} initialTheme={p?.theme} initialStep={searchParams.repair ? 2 : 0} />;
}
