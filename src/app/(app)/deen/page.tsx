import Link from 'next/link';
import { ArrowUpRight, BookOpen, Heart, MoonStar, Sparkles } from 'lucide-react';
import { GeometricDivider, ManuscriptContentFrame } from '@/components/islamic-design';

const LIBRARIES = [
  {
    href: '/deen/quran',
    name: 'Quran',
    description: 'Read the complete Quran in Arabic with English, Urdu and Hindi translations.',
    detail: 'The complete Quran',
    Icon: BookOpen,
  },
  {
    href: '/deen/sunnah',
    name: 'Sunnah',
    description: 'Explore prophetic guidance across everyday life, with source references and practical context.',
    detail: 'Teachings and practice',
    Icon: MoonStar,
  },
  {
    href: '/deen/dhikr',
    name: 'Dhikr',
    description: 'A focused space for morning and evening remembrance, with verified counts and clear references.',
    detail: 'Morning and evening adhkar',
    Icon: Sparkles,
  },
  {
    href: '/deen/dua',
    name: 'Dua',
    description: 'Browse supplications from the Quran and Sunnah, presented with their meanings and sources.',
    detail: 'Supplications and references',
    Icon: Heart,
  },
];

export default function DeenPage() {
  return (
    <div className="animate-rise space-y-8">
      <header className="relative overflow-hidden rounded-3xl border border-accent/25 bg-surface p-7 sm:p-10">
        <div aria-hidden className="islamic-pattern pointer-events-none absolute inset-y-0 right-0 w-1/3 opacity-[0.12]" />
        <div className="relative max-w-2xl">
          <p className="eyebrow">A carefully curated Islamic library</p>
          <h1 className="serif mt-3 text-5xl sm:text-6xl">Deen</h1>
          <p className="mt-4 max-w-xl text-sm leading-7 text-muted sm:text-base">
            Explore guidance, remembrance and supplication in a calm reading space. Religious quotations are kept distinct from translations and shown with their sources.
          </p>
          <GeometricDivider className="mt-7 justify-start" />
        </div>
      </header>

      <section aria-label="Deen libraries" className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {LIBRARIES.map(({ href, name, description, detail, Icon }) => (
          <Link key={href} href={href} className="group block min-h-64 rounded-2xl focus-visible:outline-offset-4">
            <ManuscriptContentFrame className="flex h-full flex-col bg-surface p-6 transition-colors group-hover:bg-elevated">
              <div className="flex items-start justify-between gap-4">
                <span className="flex h-12 w-12 items-center justify-center rounded-full border border-accent/35 bg-bg text-accent-strong">
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <ArrowUpRight className="h-5 w-5 text-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent-strong" aria-hidden />
              </div>
              <p className="eyebrow mt-6">{detail}</p>
              <h2 className="serif mt-1 text-3xl">{name}</h2>
              <p className="mt-3 flex-1 text-sm leading-6 text-muted">{description}</p>
              <span className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-accent-strong">Open library</span>
            </ManuscriptContentFrame>
          </Link>
        ))}
      </section>

      <p className="max-w-3xl text-xs leading-5 text-muted">
        Content is presented with attribution and is not a substitute for qualified scholarly guidance. Unverified material is not shown in the public library.
      </p>
    </div>
  );
}
