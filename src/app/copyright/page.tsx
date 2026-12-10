import Link from 'next/link';
import { Wordmark } from '@/components/brand';
import { publicPageMetadata } from '@/lib/site';

export const metadata = publicPageMetadata(
  'Copyright and Intellectual Property',
  "Review MOMIN's intellectual-property information, third-party rights, and content-use guidance.",
  '/copyright',
);

export default function Page() {
  return <div className="min-h-screen px-6 py-8 sm:px-12"><Wordmark /><main className="mx-auto max-w-2xl py-16"><h1 className="serif mb-8 text-4xl">Copyright and Intellectual Property</h1><div className="space-y-5 text-[15px] leading-relaxed text-fg/85"><p>MOMIN branding, software and original materials are protected by applicable law. Third-party translations, sources, audio, fonts and images remain subject to their respective rights.</p><p>Do not upload or redistribute material you are not authorized to use. Rights owners may submit a notice through the grievance contact, once published.</p><p>The operator must complete the content licensing inventory and maintain access-controlled evidence of permissions.</p></div><Link href="/" className="mt-12 inline-block text-sm text-muted underline underline-offset-4 hover:text-fg">Back</Link></main></div>;
}
