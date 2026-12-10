'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity, BookOpen, CalendarDays, ClipboardCheck, FileText, FolderOpen, Gauge,
  Image, LogOut, MoonStar, Settings, Sparkles, Users,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button, useToast } from '@/components/ui';
import { cn } from '@/lib/utils';

type AdminRole = 'super_admin' | 'content_admin' | 'community_moderator' | 'support_admin' | 'read_only_admin' | 'reviewer';

const NAV = [
  { href: '/admin', label: 'Dashboard', Icon: Gauge },
  { href: '/admin/sunnah', label: 'Deen · Sunnah', Icon: MoonStar },
  { href: '/admin/dhikr', label: 'Manage Dhikr', Icon: Sparkles },
  { href: '/admin/dua', label: 'Manage Dua', Icon: BookOpen },
  { href: '/admin/reviews', label: 'Content Reviews', Icon: ClipboardCheck },
  { href: '/admin/categories', label: 'Categories', Icon: FolderOpen },
  { href: '/admin/islamic-months', label: 'Islamic Months', Icon: CalendarDays, contentStaff: true },
  { href: '/admin/media', label: 'Media Library', Icon: Image },
  { href: '/admin/administrators', label: 'Administrators', Icon: Users, superAdmin: true },
  { href: '/admin/activity', label: 'Activity Logs', Icon: Activity, superAdmin: true },
  { href: '/admin/settings', label: 'Settings', Icon: Settings, superAdmin: true },
];

export function AdminShell({
  children,
  email,
  role,
}: {
  children: ReactNode;
  email: string;
  role: AdminRole;
}) {
  const path = usePathname();
  const router = useRouter();
  const toast = useToast();
  const [signingOut, setSigningOut] = useState(false);
  const links = NAV.filter((item) =>
    (!item.superAdmin || role === 'super_admin')
    && (!item.contentStaff || ['super_admin', 'content_admin', 'reviewer'].includes(role)),
  );

  const signOut = async () => {
    setSigningOut(true);
    const { error } = await createClient().auth.signOut();
    setSigningOut(false);
    if (error) {
      toast('error', 'Could not sign out. Please try again.');
      return;
    }
    router.replace('/login');
    router.refresh();
  };

  return (
    <div className="admin-theme min-h-dvh bg-bg text-fg">
      <header className="sticky top-0 z-30 border-b border-line/15 bg-surface">
        <div className="mx-auto flex h-16 max-w-[1500px] items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/admin" className="flex items-center gap-3" aria-label="MOMIN Admin dashboard">
            <span className="serif text-xl font-semibold tracking-[0.12em] text-accent-strong">MOMIN</span>
            <span className="rounded border border-accent/35 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">Admin</span>
          </Link>
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="max-w-56 truncate text-sm font-medium">{email}</p>
              <p className="text-[10px] uppercase tracking-[0.14em] text-muted">{role.replace('_', ' ')}</p>
            </div>
            <Button size="sm" onClick={signOut} loading={signingOut} aria-label="Sign out of admin panel">
              <LogOut className="h-4 w-4" /><span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        </div>
      </header>
      <div className="mx-auto grid max-w-[1500px] gap-5 px-3 py-4 sm:px-6 sm:py-6 lg:grid-cols-[230px_minmax(0,1fr)]">
        <nav aria-label="Admin panel" className="scroll-x flex gap-1 rounded-2xl border border-line/15 bg-surface p-2 lg:sticky lg:top-20 lg:h-fit lg:flex-col">
          {links.map(({ href, label, Icon }) => {
            const active = path === href || (href !== '/admin' && path.startsWith(`${href}/`));
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors',
                  active ? 'bg-accent-strong/10 text-accent-strong' : 'text-muted hover:bg-elevated hover:text-fg',
                )}
              >
                <Icon className="h-4 w-4" aria-hidden />
                <span>{label}</span>
              </Link>
            );
          })}
          <Link href="/home" className="mt-1 flex shrink-0 items-center gap-3 rounded-xl border-t border-line/10 px-3 py-3 text-sm text-muted hover:text-fg">
            <FileText className="h-4 w-4" aria-hidden />
            <span>Return to MOMIN</span>
          </Link>
        </nav>
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
