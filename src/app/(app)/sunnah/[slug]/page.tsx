import { redirect } from 'next/navigation';

export default function SunnahDetailCompatibilityRoute({ params }: { params: { slug: string } }) {
  redirect(`/deen/sunnah/${encodeURIComponent(params.slug)}`);
}
