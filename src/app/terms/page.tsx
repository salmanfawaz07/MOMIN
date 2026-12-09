import Link from 'next/link';
import { Wordmark } from '@/components/brand';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Terms' };

export default async function Page() {
  const sb = await createClient();
  const { data } = await sb.from('site_content').select('title, body').eq('key', 'terms').maybeSingle();
  const fallback = `MOMIN Terms of Service
Effective date: 10 December 2026
Website: https://mominnoor.vercel.app/

1. About MOMIN
MOMIN is an Islamic lifestyle and personal habit platform operated by Mohammed Salman Fawaz, founder and individual operator. It provides tools and content intended to support religious practice, personal habits and self-improvement.

2. Acceptance
By creating an account or using MOMIN, you agree to these Terms and the Privacy Policy. If you do not agree, do not use the service.

3. Accounts and age groups
MOMIN welcomes users of all age groups and does not impose a blanket 18+ restriction. Give accurate account information and protect your credentials. You are responsible for activity through your account and should promptly report suspected unauthorized access.

The registration flow asks for date of birth. If the user indicates they are under 18, it requests a parent/guardian review. An email link confirms access to that email address only; it does not verify adult identity, age or the parent/guardian relationship. MOMIN has not integrated an approved adult verification provider, so these requests remain pending and no under-18 account is created or activated. This is not a blanket restriction on users under 18. The verification method and legal basis for any processing during a pending request require qualified legal review before public use.

4. Free service
MOMIN is currently free and displays no advertisements. Features may change subject to applicable law. No paid subscription or advertising service is offered by these Terms.

5. Acceptable use
Do not use MOMIN unlawfully; attempt unauthorized access; disrupt, damage or evade security controls; access another person's account or private information; upload unlawful, abusive, deceptive or infringing material; harass, impersonate, spam or threaten users; or misuse reporting, blocking or moderation tools.

6. Community, posts and messages
Community posts and comments are user submissions that may be visible to other users according to the relevant visibility settings and feature rules. You choose whether to publish a post; do not publish personal or sensitive information unless you intend it to be shared.

Direct messages are intended for the conversation participants and are not public posts. Do not send information that should not be shared with the recipient. Users may report content or block users. MOMIN may review report information, remove or restrict content, limit accounts, and take other proportionate safety or legal action. Decisions may be raised with the grievance contact below; the applicable legal process takes precedence.

7. User content and intellectual property
You remain responsible for content you submit and confirm that you have the rights and authority to submit it. You retain your rights in your content. You grant MOMIN a non-exclusive permission to host, store, reproduce, format, transmit and display that content only as reasonably necessary to operate the features you choose, provide the service through its providers, and address safety, moderation and legal requirements. This permission ends when the content is removed, subject to copies retained for technical, security, backup or legal reasons.

MOMIN names, branding and original platform materials are not licensed for unauthorized use. Third-party religious texts, translations, images, fonts and other materials remain subject to their own rights and licences.

8. Religious and feature limitations
Islamic educational material is provided for general information. Verify important religious matters with qualified scholars and reliable sources. MOMIN does not guarantee religious, personal, academic, health or other outcomes.

Prayer times, Qibla calculations, location results and notifications may be inaccurate, unavailable or delayed. Web Push delivery depends on browser/device permission, connectivity and providers. These features are not guarantees and should not replace independent verification or qualified guidance.

9. Third-party services
MOMIN relies on services including Supabase, Vercel, Aladhan and OpenStreetMap Nominatim for some features. Third-party terms and privacy practices apply to their services. MOMIN does not promise a particular provider hosting location or certification.

10. Moderation, suspension and deletion
MOMIN may remove or restrict content or suspend access where reasonably necessary for safety, security, service integrity, these Terms or legal obligations. You may request account deletion through account settings or contact the operator. Deletion timing and removal from backups or all provider systems are not guaranteed; see the Privacy Policy.

11. Availability and changes
MOMIN aims to operate the service but does not guarantee uninterrupted or error-free availability. Features may be maintained, changed or discontinued subject to applicable law.

12. Liability and statutory rights
To the extent permitted by applicable law, MOMIN is not responsible for indirect or consequential loss arising from use of the platform. Nothing in these Terms excludes rights, remedies or liabilities that cannot lawfully be excluded or limited, including mandatory consumer protections.

13. Governing law and disputes
These Terms are governed by the laws applicable in India. Disputes are subject to courts of competent jurisdiction in India, without limiting any mandatory consumer right or forum. This clause is subject to review by qualified Indian counsel.

14. Changes and contact
Material changes will be published with an updated effective date. Where required by law, users will be notified or asked to provide consent.

Operator: Mohammed Salman Fawaz
Grievance contact: Mohammed Salman Fawaz
Email: mohammedsalmanfawaz@gmail.com
Postal address: not published.

The formal designation, process and response timelines for any statutory grievance role must be confirmed with qualified Indian counsel before launch.`;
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
