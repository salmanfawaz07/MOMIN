import Link from 'next/link';
import { Wordmark } from '@/components/brand';
import { publicPageMetadata } from '@/lib/site';

export const metadata = publicPageMetadata(
  'Content Reporting',
  'Learn how to report Community posts or profiles and how MOMIN handles content reports.',
  '/report-content',
);

export default function Page() {
  return <div className="min-h-screen px-6 py-8 sm:px-12"><Wordmark /><main className="mx-auto max-w-2xl py-16"><h1 className="serif mb-8 text-4xl">Reporting Content</h1><div className="space-y-5 text-[15px] leading-relaxed text-fg/85"><p>Authenticated users may report posts or profiles with a reason and optional details. Reports are restricted to the moderation workflow and should not be used for malicious targeting.</p><p>MOMIN may hide, remove or escalate content, restrict access and preserve evidence for safety or legal requirements. Where appropriate, affected users may submit an appeal through the grievance route.</p></div><Link href="/" className="mt-12 inline-block text-sm text-muted underline underline-offset-4 hover:text-fg">Back</Link></main></div>;
}
