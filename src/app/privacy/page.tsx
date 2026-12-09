import Link from 'next/link';
import { Wordmark } from '@/components/brand';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Privacy' };

export default async function Page() {
  const sb = await createClient();
  const { data } = await sb.from('site_content').select('title, body').eq('key', 'privacy').maybeSingle();
  const fallback = `MOMIN Privacy Policy
**Effective Date: 10 December 2026**

Your privacy matters to us.

1. **Information:** We collect account details, profile information, habits, schedules, activity and progress records.
2. **Purpose:** We use this information to operate, maintain, personalise and improve MOMIN.
3. **Privacy:** Personal habits and progress are private by default. Community posts may be public, and messages are accessible to their intended participants.
4. **Sharing:** We do not sell your personal information. Data may be processed by trusted service providers to operate MOMIN.
5. **Security:** We use appropriate security measures to protect your personal information.
6. **Third Parties:** MOMIN uses services such as Supabase and Vercel to provide its features.
7. **Parental Consent:** Users below 18 require valid parental or legal guardian consent, and related information may be processed to manage that consent.
8. **Your Rights:** You may request access, correction or deletion of your personal information, subject to applicable laws.
9. **Updates:** This Privacy Policy may be updated as MOMIN evolves.

Responsible person: Mohammed Salman Fawaz
Privacy and grievance contact: mohammedsalmanfawaz@gmail.com

No adult identity or guardian-relationship verification provider is currently integrated. Email ownership verification does not prove adult identity or the parent/guardian relationship, and under-18 consent requests remain pending. Qualify applicable legal requirements and retention or deletion processes with qualified Indian counsel before public use involving children.`;
  const legacySeed = 'MOMIN Privacy Notice is maintained in the application privacy page. The operator must complete its identity, contact details and verified retention/subprocessor details before public launch.';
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
