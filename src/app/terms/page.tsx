import Link from 'next/link';
import { Wordmark } from '@/components/brand';
import { publicPageMetadata } from '@/lib/site';

export const dynamic = 'force-dynamic';
export const metadata = publicPageMetadata(
  'Terms',
  'Review the terms for using MOMIN, including accounts, community participation, and service use.',
  '/terms',
);

export default function Page() {
  const body = `MOMIN Terms of Service
Effective Date: 10 December 2026

By using MOMIN, you agree to the following:

1. MOMIN is open to everyone. Users below 18 must have valid parental or legal guardian consent. Users aged 18 and above can join independently.
2. Use MOMIN responsibly and lawfully.
3. Do not misuse, damage, hack or disrupt the platform.
4. You are responsible for your account and its activities.
5. Do not post harmful, abusive, misleading or unlawful content or violate anyone's rights.
6. MOMIN provides Islamic educational content, including Dua, Dhikr and Sunnah, for informational purposes and does not issue Fatwas or guarantee personal, academic, health or religious outcomes.
7. Community posts may be visible to other users, while messages are intended for conversation participants.
8. We may suspend accounts that violate these Terms.
9. We may update or discontinue features when necessary.
10. Continued use means acceptance of updated Terms, where permitted by law.

Contact: mohammedsalmanfawaz@gmail.com`;
  return (
    <div className="min-h-screen px-6 py-8 sm:px-12">
      <Wordmark />
      <main className="mx-auto max-w-2xl py-16">
        <div className="whitespace-pre-wrap text-[15px] leading-relaxed text-fg/85">{body}</div>
        <Link href="/" className="mt-12 inline-block text-sm text-muted underline underline-offset-4 hover:text-fg">Back</Link>
      </main>
    </div>
  );
}
