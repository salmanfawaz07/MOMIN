'use client';
import { useRouter } from 'next/navigation';
import { Button } from './ui';
import { createClient } from '@/lib/supabase/client';
export function SetupProblem({ detail }: { detail?: string }) {
  const router = useRouter();
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="serif text-3xl">Your profile could not be loaded</h1>
      <p className="max-w-md text-sm text-muted">Make sure all three SQL files in <code>supabase/migrations</code> (0001, 0002, 0003) have been run in your Supabase project, then sign in again.</p>
      {detail && <p className="max-w-md break-words text-xs text-muted/80">{detail}</p>}
      <Button onClick={async () => { await createClient().auth.signOut(); router.replace('/login'); router.refresh(); }}>Sign out</Button>
    </div>
  );
}
