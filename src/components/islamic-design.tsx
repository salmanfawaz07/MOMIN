import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function IslamicPatternBackground({ children, className, ...props }: ComponentPropsWithoutRef<'div'>) {
  return <div {...props} className={cn('islamic-pattern', className)}>{children}</div>;
}

export function OrnamentalBorder({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn('ornamental-border', className)} />;
}

export function GeometricDivider({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn('geometric-divider', className)}><span /></div>;
}

export function IslamicArchFrame({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('islamic-arch', className)}>{children}</div>;
}

export function GoldSectionHeading({ children, className }: { children: ReactNode; className?: string }) {
  return <h2 className={cn('gold-section-heading font-serif', className)}>{children}</h2>;
}

export function ManuscriptContentFrame({ children, className, ...props }: ComponentPropsWithoutRef<'section'>) {
  return <section {...props} className={cn('manuscript-content-frame rounded-2xl', className)}>{children}</section>;
}
