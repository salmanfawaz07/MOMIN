import Link from 'next/link';
import { ArrowUpRight, BookOpen, CalendarDays, ClipboardCheck, FileText, MoonStar, Sparkles } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';

const cards = [
  { href: '/admin/dhikr', label: 'Dhikr library', Icon: Sparkles, text: 'Create and maintain Dhikr entries.' },
  { href: '/admin/dua', label: 'Dua library', Icon: BookOpen, text: 'Manage translations and source references.' },
  { href: '/admin/sunnah', label: 'Sunnah library', Icon: MoonStar, text: 'Add, review, and publish Sunnah entries.' },
  { href: '/admin/reviews', label: 'Review queue', Icon: ClipboardCheck, text: 'Approve or return submitted content.' },
  { href: '/admin/categories', label: 'Categories', Icon: FileText, text: 'Organize the Dhikr and Dua libraries.' },
  { href: '/admin/islamic-months', label: 'Islamic Months', Icon: CalendarDays, text: 'Prepare and publish verified Hijri month content.' },
];

export default async function AdminDashboardPage() {
  const sb = await createClient();
  const [dhikr, dua, sunnah, review, published, canEditMonths, canReviewMonths] = await Promise.all([
    sb.from('deen_entries').select('id', { count: 'exact', head: true }).eq('content_type', 'dhikr').is('deleted_at', null),
    sb.from('deen_entries').select('id', { count: 'exact', head: true }).eq('content_type', 'dua').is('deleted_at', null),
    sb.from('sunnah_entries').select('id', { count: 'exact', head: true }).is('deleted_at', null),
    sb.from('deen_entries').select('id', { count: 'exact', head: true }).eq('status', 'in_review').is('deleted_at', null),
    sb.from('deen_entries').select('id', { count: 'exact', head: true }).eq('status', 'published').is('deleted_at', null),
    sb.rpc('has_admin_permission', { p_permission: 'content.edit' }),
    sb.rpc('has_admin_permission', { p_permission: 'content.review' }),
  ]);
  const result = [dhikr, dua, sunnah, review, published].find((item) => item.error);
  if (result?.error) throw new Error(`Could not load CMS dashboard: ${result.error.message}`);
  if (canEditMonths.error || canReviewMonths.error) throw new Error('Could not verify Islamic month permissions.');
  const visibleCards = canEditMonths.data || canReviewMonths.data
    ? cards
    : cards.filter((card) => card.href !== '/admin/islamic-months');

  return (
    <div className="animate-rise space-y-7">
      <header><p className="eyebrow">MOMIN · editorial control room</p><h1 className="serif mt-1 text-4xl sm:text-5xl">Admin dashboard</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-muted">Manage the Deen library while keeping review, publication, and source attribution separate.</p></header>
      <section aria-label="Content overview" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {[
          ['Dhikr entries', dhikr.count ?? 0],
          ['Dua entries', dua.count ?? 0],
          ['Sunnah entries', sunnah.count ?? 0],
          ['Awaiting review', review.count ?? 0],
          ['Published Deen entries', published.count ?? 0],
        ].map(([label, count]) => <div key={label} className="card border-accent/15 p-4"><p className="eyebrow">{label}</p><p className="serif mt-2 text-3xl tabular-nums">{count}</p></div>)}
      </section>
      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {visibleCards.map(({ href, label, Icon, text }) => <Link key={href} href={href} className="card group flex min-h-36 items-start justify-between gap-4 p-5 transition-colors hover:bg-elevated"><div><Icon className="h-5 w-5 text-accent-strong" aria-hidden /><h2 className="serif mt-4 text-2xl">{label}</h2><p className="mt-1 text-sm text-muted">{text}</p></div><ArrowUpRight className="h-4 w-4 text-muted transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent-strong" aria-hidden /></Link>)}
      </section>
    </div>
  );
}
