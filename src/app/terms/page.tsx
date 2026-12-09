import Link from 'next/link';
import { Wordmark } from '@/components/brand';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Terms' };

export default async function Page() {
  const sb = await createClient();
  const { data } = await sb.from('site_content').select('title, body').eq('key', 'terms').maybeSingle();
  const fallback = `MOMIN Terms of Service
**Effective Date: 10 December 2026**

By using MOMIN, you agree to the following:

1. MOMIN is open to everyone. Users below 18 must have valid parental or legal guardian consent. Users aged 18 and above can join independently.
2. Use MOMIN responsibly and lawfully.
3. Do not misuse, damage, hack or disrupt the platform.
4. You are responsible for your account and its activities.
5. Do not post harmful, abusive, misleading or unlawful content or violate anyone's rights.
6. MOMIN provides Islamic educational content, including Dua, Dhikr and Sunnah, for informational purposes and does not issue Fatwas or guarantee personal, academic, health or religious outcomes.
7. Community posts may be visible to other users, while messages are intended for conversation participants.
8. We may suspend accounts that violate these Terms.
9. We may update or discontinue features when necessary.
10. Continued use means acceptance of updated Terms, where permitted by law.

Operator: Mohammed Salman Fawaz
Privacy and grievance contact: mohammedsalmanfawaz@gmail.com

An approved adult identity and guardian-relationship verification method is not yet integrated. Until it is, under-18 consent requests remain pending and accounts are not activated. Email access alone does not prove adult identity or the parent/guardian relationship. Formal legal review by qualified Indian counsel is recommended before public use involving children.`;
  const legacySeed = 'MOMIN Terms of Service are maintained in the application terms page. The operator must complete its identity, grievance contact and effective date before public launch.';
  const publishedBody = data?.body?.trim() && data.body.trim() !== legacySeed ? data.body : fallback;
  return (
    <div className="min-h-screen px-6 py-8 sm:px-12">
      <Wordmark />
      <main className="mx-auto max-w-2xl py-16">
        {data?.title ? <h1 className="serif mb-8 text-4xl">{data.title}</h1> : null}
        <div className="whitespace-pre-wrap text-[15px] leading-relaxed text-fg/85">{publishedBody}</div>
        <Link href="/" className="mt-12 inline-block text-sm text-muted underline underline-offset-4 hover:text-fg">Back</Link>
      </main>
    </div>
  );
}
