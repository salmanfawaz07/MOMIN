import Link from 'next/link';
import { Wordmark } from '@/components/brand';
import { publicPageMetadata } from '@/lib/site';

export const metadata = publicPageMetadata(
  'Cookie and Browser Storage Disclosure',
  "Understand MOMIN's use of essential cookies, browser storage, and service-worker caches.",
  '/cookies',
);

export default function Page() {
  return <div className="min-h-screen px-6 py-8 sm:px-12"><Wordmark /><main className="mx-auto max-w-2xl py-16"><h1 className="serif mb-8 text-4xl">Cookies and Browser Storage</h1><div className="space-y-5 text-[15px] leading-relaxed text-fg/85"><p>MOMIN uses essential authentication cookies/storage, preferences and service-worker caches needed to operate and retain requested settings.</p><p>Third-party providers may set or process identifiers when their features are used. Browser storage can be cleared, and blocking essential storage may prevent sign-in or synchronization.</p><p>A consent banner is not evidence of lawful handling for every category. The operator must complete a consent inventory and publish provider-specific details before launch.</p></div><Link href="/" className="mt-12 inline-block text-sm text-muted underline underline-offset-4 hover:text-fg">Back</Link></main></div>;
}
