import Link from 'next/link';
import { Wordmark } from '@/components/brand';
import { publicPageMetadata } from '@/lib/site';

export const metadata = publicPageMetadata(
  'Grievance and Complaints',
  'Find contact information and guidance for privacy requests, complaints, and account concerns.',
  '/grievance',
);

export default function Page() {
  return <div className="min-h-screen px-6 py-8 sm:px-12"><Wordmark /><main className="mx-auto max-w-2xl py-16"><h1 className="serif mb-8 text-4xl">Grievance and Complaints</h1><div className="space-y-5 text-[15px] leading-relaxed text-fg/85"><p>For privacy requests, complaints or account concerns, contact Mohammed Salman Fawaz, MOMIN's operator and founder.</p><p>Email: <a className="underline underline-offset-4" href="mailto:mohammedsalmanfawaz@gmail.com">mohammedsalmanfawaz@gmail.com</a></p><p>For Community concerns, use the in-app report and block controls where available. Include the relevant account, content identifier, date and a concise explanation. Do not send passwords or unnecessary sensitive information.</p><p>Requests will be reviewed and handled under the requirements and timelines applicable to the issue. The formal statutory grievance designation and process require confirmation by qualified Indian counsel. No postal address is published.</p></div><Link href="/" className="mt-12 inline-block text-sm text-muted underline underline-offset-4 hover:text-fg">Back</Link></main></div>;
}
