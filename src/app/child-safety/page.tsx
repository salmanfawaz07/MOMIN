import Link from 'next/link';
import { Wordmark } from '@/components/brand';
import { publicPageMetadata } from '@/lib/site';

export const metadata = publicPageMetadata(
  'Child Safety and Age Policy',
  "Read MOMIN's public child safety and age policy, including guidance for safe use of the Community.",
  '/child-safety',
);

export default function Page() {
  return <div className="min-h-screen px-6 py-8 sm:px-12"><Wordmark /><main className="mx-auto max-w-2xl py-16"><h1 className="serif mb-8 text-4xl">Child Safety and Age Policy</h1><div className="space-y-5 text-[15px] leading-relaxed text-fg/85"><p>The operator must set and publish a lawful minimum age after legal review. Under-age accounts must not be knowingly created or used in violation of the selected policy.</p><p>Community and notification features must not encourage exploitation or unsafe sharing of personal information. Suspected child-safety concerns should be escalated through the grievance and security channels.</p></div><Link href="/" className="mt-12 inline-block text-sm text-muted underline underline-offset-4 hover:text-fg">Back</Link></main></div>;
}
