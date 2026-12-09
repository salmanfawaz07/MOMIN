import Link from 'next/link';
import { Wordmark } from '@/components/brand';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Privacy' };

export default async function Page() {
  const sb = await createClient();
  const { data } = await sb.from('site_content').select('title, body').eq('key', 'privacy').maybeSingle();
  const fallback = `MOMIN Privacy Policy
Effective date: 10 December 2026
Website: https://mominnoor.vercel.app/

1. Who operates MOMIN
MOMIN is operated by Mohammed Salman Fawaz, the founder and individual operator. He is the contact for privacy requests and grievance handling. No postal address is published. Any statutory grievance-officer designation and applicable timelines remain subject to review by qualified Indian counsel.

2. Information MOMIN processes
Depending on your use of the service, this may include:
- Account data: email address, authentication/account identifiers and account status.
- Profile data: display name, Community username, optional bio and avatar.
- Personal activity: habits, schedules, completion records, goals, achievements and Salah records.
- Prayer settings and location: prayer preferences, selected calculation settings, city, timezone and coordinates you choose to provide or obtain through device location.
- Community data: public posts, comments, likes, follows, reports, blocks and uploaded Community images.
- Messages: message text, image attachments, participants, timestamps and read status for direct conversations.
- Notifications: preferences and push subscription endpoint/key material needed to deliver notifications.
- Parent/guardian consent requests: for a pending under-18 registration, the child's date of birth and the guardian's name, email address and stated relationship, plus consent and verification status.
- Technical/security data: request and access information that MOMIN or infrastructure providers process to operate, secure and troubleshoot the service. MOMIN does not claim a specific inventory of provider-side IP/device logs here.

3. How information is used
Information is used to create and secure accounts; provide habit, Salah, prayer-time, Qibla, Deen, Tasbih and Community features; save your settings and progress; deliver notifications you enable; respond to reports and requests; prevent misuse; and meet legal obligations.

MOMIN is currently free and displays no advertisements. No data-sale feature was found in the application code reviewed. The operator must confirm that no off-platform sale or sharing practice contradicts this before publication; no broader claim about off-platform practices is made here.

4. Community posts and private messages
Posts and comments you publish are intended to be visible to other users according to Community visibility settings and the feature's display rules. Do not include information you want to keep private. Private habits, Salah records and achievements are not automatically published.

Direct messages are not public posts. The application is designed to restrict message access to participants in that conversation. Users may report or block another user; moderation and safety actions may be taken on reported material and information supplied with a report. Do not send sensitive information through Community messaging.

5. Location and third-party services
If you use location or prayer-time features, MOMIN stores the selected prayer location and settings with your prayer preferences. Prayer-time requests may send coordinates, date and calculation settings to Aladhan. Place searches use OpenStreetMap Nominatim and send the search query. Supabase provides database, authentication and storage services; Vercel provides website hosting/deployment. Browser and push-service providers may process information needed to deliver web push notifications.

These providers may process information under their own terms and privacy notices. Their precise processing locations, international transfer arrangements and retention practices have not been independently confirmed here; no particular hosting country or provider certification is promised.

6. Consent and choices
At registration, the application asks you to accept the Terms and acknowledge the Privacy Policy. These acknowledgements do not by themselves establish that every processing activity uses consent as its legal basis. The application is designed to record acceptance when the account is created, but the production migration state and completeness of records for earlier accounts have not been independently verified. A parent/guardian may withdraw a pending consent request through its status/review page; other privacy requests can be sent to the contact in section 12. Withdrawal may affect features that need the relevant information.

You can change Community visibility, notification and profile settings where those controls are available. You may also request access, correction or deletion by contacting the operator.

7. Children and parental safeguards
MOMIN welcomes users of all age groups; it does not impose a blanket 18+ restriction. If registration indicates a user is under 18, the current flow collects the date of birth and guardian details to create a pending request and send a review link. The guardian's email link confirms access to that email account only. It does not establish adult identity, age or the parent/guardian relationship.

MOMIN has not integrated an approved adult identity/age and parent/guardian relationship verification provider. Therefore, a guardian's submitted consent remains pending, no under-18 account is created or activated, and consent-dependent features remain unavailable. This flow does not claim that email verification alone is legally sufficient. The precise verification method and any processing permitted while obtaining consent require review against applicable law by qualified Indian counsel before this flow is enabled for public use.

8. Retention and deletion
Information is kept while needed to provide and secure the service and for other purposes described in this Policy, subject to applicable law. MOMIN has not established or verified fixed retention periods for each data category, security logs or backups and does not promise immediate deletion from backups or provider systems.

You can request account deletion through account settings. The application attempts to delete the authentication account and associated database records and some uploaded media. The completeness and timing of deletion across all storage paths, provider systems and backups have not been independently verified. Contact the operator if you need help or believe information remains after deletion.

9. Security
MOMIN uses authentication, access controls and database row-level policies in parts of the application. No internet service can guarantee absolute security. The effective production migration state, cross-account isolation and provider-side controls require verification; this Policy is not a certification or guarantee.

If a personal-data incident occurs, the operator will assess containment, applicable reporting and notification duties, and communications required by law. This statement does not replace any statutory deadline.

10. Your requests
Subject to applicable law, you may ask to access or correct information, request deletion, withdraw consent where consent is the basis, or raise a grievance. Send a request using the contact below and identify the account sufficiently for the operator to verify it. MOMIN will handle requests under the requirements and timelines that apply; no additional statutory timeline is represented here.

11. Browser storage and policy changes
MOMIN uses authentication cookies, browser storage for selected preferences/progress features, and a service worker for web-app and notification functionality. Browser settings can clear or restrict storage; this may affect sign-in or features. No advertising cookies or advertising integration were identified in the application code reviewed.

The effective date above identifies this version. Material changes will be reflected in the published Policy and users will be notified or asked to act where required by law.

12. Privacy and grievance contact
Responsible person: Mohammed Salman Fawaz, operator and founder.
Email: mohammedsalmanfawaz@gmail.com
Postal address: not published.

The formal designation, process and response timelines for any statutory grievance role must be confirmed with qualified Indian counsel before launch.`;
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
