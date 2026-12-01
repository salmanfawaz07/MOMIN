import Link from 'next/link';
import { ArrowRight, UsersRound } from 'lucide-react';

export default function CommunityPage() {
  return (
    <div className="animate-rise">
      <section className="card relative isolate overflow-hidden px-6 py-14 text-center sm:px-12 sm:py-20">
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_50%_0%,rgb(255_255_255_/_0.06),transparent_65%)]" />
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-line/15 bg-line/5 text-sky-strong">
          <UsersRound className="h-6 w-6" aria-hidden />
        </span>
        <p className="eyebrow mt-7 text-sky-strong">Coming soon</p>
        <h1 className="serif mt-3 text-4xl sm:text-5xl">Community</h1>
        <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-muted sm:text-base">
          A new space for shared inspiration is on its way. Your habits and progress remain private in the meantime.
        </p>
        <Link href="/home" className="mt-8 inline-flex h-10 items-center justify-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-accent-ink transition hover:opacity-90">
          Back to Home <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </section>
    </div>
  );
}
