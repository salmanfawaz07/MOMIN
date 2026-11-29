import Link from 'next/link';
import { Wordmark } from '@/components/brand';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Privacy' };

export default async function Page() {
  const sb = await createClient();
  const { data } = await sb.from('site_content').select('title, body').eq('key', 'privacy').maybeSingle();
  return (
    <div className="min-h-screen px-6 py-8 sm:px-12">
      <Wordmark />
      <main className="mx-auto max-w-2xl py-16">
        {data?.title ? <h1 className="serif mb-8 text-4xl">{data.title}</h1> : null}
        {data?.body ? <div className="whitespace-pre-wrap text-[15px] leading-relaxed text-fg/85">{data.body}</div> : <p className="text-sm text-muted">Nothing has been published here yet.</p>}
        <Link href="/" className="mt-12 inline-block text-sm text-muted underline underline-offset-4 hover:text-fg">Back</Link>
      </main>
    </div>
  );
}
