import Link from 'next/link';
import { Wordmark } from '@/components/brand';
import { publicPageMetadata } from '@/lib/site';

export const metadata = publicPageMetadata(
  'Account Deletion and Retention',
  "Read MOMIN's account deletion and retention information, including account removal and data-retention considerations.",
  '/account-deletion',
);

export default function Page() {
  return <div className="min-h-screen px-6 py-8 sm:px-12"><Wordmark /><main className="mx-auto max-w-2xl py-16"><h1 className="serif mb-8 text-4xl">Account Deletion</h1><div className="space-y-5 text-[15px] leading-relaxed text-fg/85"><p>Where available, the authenticated account deletion control requires confirmation with the account email. Deleting an account is intended to remove the Auth user and owned database records.</p><p>Deletion may be delayed or limited by active backups, legal/security retention, abuse evidence or third-party processing constraints. Uploaded media should be reconciled separately and is not guaranteed to disappear immediately.</p><p>Before launch, publish confirmed retention periods and a manual deletion route for users who cannot access settings.</p></div><Link href="/" className="mt-12 inline-block text-sm text-muted underline underline-offset-4 hover:text-fg">Back</Link></main></div>;
}
