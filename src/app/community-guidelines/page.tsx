import Link from 'next/link';
import { Wordmark } from '@/components/brand';
import { publicPageMetadata } from '@/lib/site';

export const metadata = publicPageMetadata(
  'Community Guidelines',
  'Learn the standards for respectful, safe participation and content sharing in MOMIN Community.',
  '/community-guidelines',
);

export default function Page() {
  return <div className="min-h-screen px-6 py-8 sm:px-12"><Wordmark /><main className="mx-auto max-w-2xl py-16"><h1 className="serif mb-8 text-4xl">Community Guidelines</h1><div className="space-y-5 text-[15px] leading-relaxed text-fg/85"><p>Respect others; do not harass, impersonate, threaten or expose private information.</p><p>Do not post spam, unlawful material, deceptive religious claims or content that infringes another person's rights.</p><p>Use reports for credible safety concerns and blocks for unwanted contact. Moderators may remove content or restrict accounts, subject to the published appeal process.</p><p>Private profiles must not expose private habits, Salah records or achievements without explicit publication.</p></div><Link href="/" className="mt-12 inline-block text-sm text-muted underline underline-offset-4 hover:text-fg">Back</Link></main></div>;
}
