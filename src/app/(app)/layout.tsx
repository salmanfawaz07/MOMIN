import { redirect } from 'next/navigation';
import { AppDataProvider } from '@/components/data';
import { SetupProblem } from '@/components/setup-problem';
import { Shell } from '@/components/shell';
import { createClient } from '@/lib/supabase/server';
import type { Profile } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect('/login');
  const cols = 'id, display_name, email, avatar_url, timezone, week_start, date_format, time_format, theme, role, onboarded';
  let { data: profile, error } = await sb.from('profiles').select(cols).eq('id', user.id).maybeSingle();
  if (!profile && !error) { // self-heal accounts created before the profile trigger existed
    await sb.rpc('ensure_profile');
    ({ data: profile, error } = await sb.from('profiles').select(cols).eq('id', user.id).maybeSingle());
  }
  // Never redirect to /login here: the middleware sends signed-in users back, which caused a login loop.
  if (!profile) return <SetupProblem detail={error?.message} />;
  if (!profile.onboarded) redirect('/onboarding');
  const { data: prayer } = await sb.from('prayer_preferences').select('latitude,longitude').eq('user_id', user.id).maybeSingle();
  if (prayer?.latitude == null || prayer?.longitude == null) redirect('/onboarding?repair=1');
  return <AppDataProvider initialProfile={{ ...profile, account_created_at: user.created_at } as Profile}><Shell>{children}</Shell></AppDataProvider>;
}
