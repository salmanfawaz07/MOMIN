import Link from 'next/link';
import { Wordmark } from '@/components/brand';
import { publicPageMetadata } from '@/lib/site';

export const metadata = publicPageMetadata(
  'Security and Responsible Disclosure',
  "Review MOMIN's security and responsible-disclosure guidance.",
  '/security',
);

export default function Page() {
  return <div className="min-h-screen px-6 py-8 sm:px-12"><Wordmark /><main className="mx-auto max-w-2xl py-16"><h1 className="serif mb-8 text-4xl">Security and Responsible Disclosure</h1><div className="space-y-5 text-[15px] leading-relaxed text-fg/85"><p>Do not test production accounts or data. Report suspected vulnerabilities through a dedicated security contact that the operator must publish before launch.</p><p>A good-faith report should avoid accessing, modifying or exfiltrating another user's data, creating persistent damage, disrupting availability or sharing secrets. Testing should use isolated staging accounts.</p><p>A security contact and service-level acknowledgement expectation remain required launch items.</p></div><Link href="/" className="mt-12 inline-block text-sm text-muted underline underline-offset-4 hover:text-fg">Back</Link></main></div>;
}
