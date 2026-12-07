import { Landing, type Slide } from '@/components/landing';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const sb = await createClient();
  const [slidesResult, authResult, memberCountResult] = await Promise.all([
    sb.from('landing_slides').select('position, label, heading, description, background_image_url').order('position'),
    sb.auth.getUser(),
    sb.rpc('public_member_count'),
  ]);
  if (memberCountResult.error) throw new Error(`Could not load the public member count. Apply supabase/migrations/0016_public_member_count.sql. ${memberCountResult.error.message}`);
  const memberCount = Number(memberCountResult.data);
  if (!Number.isSafeInteger(memberCount) || memberCount < 0) throw new Error('The public member count returned an invalid value.');
  const { data: slides } = slidesResult;
  const { data: { user } } = authResult;
  let isAdmin = false;
  if (user) { const { data } = await sb.from('profiles').select('role').eq('id', user.id).maybeSingle(); isAdmin = data?.role === 'admin'; }
  return <Landing slides={(slides ?? []) as Slide[]} signedIn={!!user} isAdmin={isAdmin} memberCount={memberCount} />;
}
