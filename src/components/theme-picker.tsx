'use client';

import { Check } from 'lucide-react';
import { THEME_OPTIONS, type ThemeId } from '@/lib/themes';
import { cn } from '@/lib/utils';

export function ThemePicker({
  value,
  onChange,
}: {
  value: ThemeId;
  onChange: (theme: ThemeId) => void;
}) {
  return (
    <div role="group" aria-label="Color theme" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {THEME_OPTIONS.map(({ id, label, color }) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={cn(
            'flex min-h-16 items-center gap-3 rounded-xl border p-3 text-left transition',
            value === id ? 'border-accent-strong bg-elevated shadow-soft' : 'border-line/15 bg-surface hover:border-accent/50',
          )}
        >
          <span
            aria-hidden
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/25 shadow-inner"
            style={{ backgroundColor: color, color: id === 'ivory' || id === 'rose-pink' ? '#30271F' : '#FFFDF7' }}
          >
            {value === id && <Check className="h-4 w-4" strokeWidth={2.5} />}
          </span>
          <span className="text-sm font-medium text-fg">{label}</span>
        </button>
      ))}
    </div>
  );
}
