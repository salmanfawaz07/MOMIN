import { Landing, type Slide } from '@/components/landing';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const sb = await createClient();
  const [{ data: slides }, { data: { user } }] = await Promise.all([sb.from('landing_slides').select('position, label, heading, description, background_image_url').order('position'), sb.auth.getUser()]);
  let isAdmin = false;
  if (user) { const { data } = await sb.from('profiles').select('role').eq('id', user.id).maybeSingle(); isAdmin = data?.role === 'admin'; }
  return <Landing slides={(slides ?? []) as Slide[]} signedIn={!!user} isAdmin={isAdmin} />;
}
