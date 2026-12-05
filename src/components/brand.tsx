import Link from 'next/link';
import { cn } from '@/lib/utils';
export function Wordmark({ href = '/', className }: { href?: string; className?: string }) {
  return <Link href={href} aria-label="MOMIN home" className={cn('serif text-[22px] font-semibold tracking-[0.28em] text-fg transition-opacity hover:opacity-75', className)}>MOMIN</Link>;
}
