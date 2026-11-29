import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
export const cn = (...i: ClassValue[]) => twMerge(clsx(i));
export const initials = (name: string, email?: string) => (name.trim() || email || '?').split(/\s+/).map((s) => s[0]).slice(0, 2).join('').toUpperCase();
export const pct = (n: number | null | undefined) => (n == null ? '–' : `${Math.round(n * 100)}%`);
export function fmtDuration(sec: number) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : m ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
}
