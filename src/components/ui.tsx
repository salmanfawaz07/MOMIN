'use client';
import { AlertCircle, Check, Loader2, X } from 'lucide-react';
import { createContext, forwardRef, useCallback, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

/* Button ------------------------------------------------------------------ */
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'sm' | 'md'; loading?: boolean };
export function Button({ variant = 'secondary', size = 'md', loading, className, children, disabled, type = 'button', ...p }: BtnProps) {
  const v = { primary: 'bg-accent text-accent-ink shadow-[0_12px_28px_rgb(155_120_67_/_.18)] hover:-translate-y-px hover:brightness-110', secondary: 'border border-line/15 bg-surface/55 backdrop-blur-md hover:border-accent/30 hover:bg-elevated/70', ghost: 'text-muted hover:bg-line/5 hover:text-fg', danger: 'border border-danger/40 bg-danger/5 text-danger hover:bg-danger/10' }[variant];
  return (
    <button type={type} disabled={disabled || loading} className={cn('inline-flex items-center justify-center gap-2 rounded-md font-medium transition disabled:cursor-not-allowed disabled:opacity-50', size === 'sm' ? 'h-8 px-3 text-[13px]' : 'h-10 px-4 text-sm', v, className)} {...p}>
      {loading && <Loader2 className="h-4 w-4 animate-[spin_1s_linear_infinite]" aria-hidden />}
      {children}
    </button>
  );
}

/* Form controls ------------------------------------------------------------ */
const control = 'w-full rounded-md border border-line/15 bg-surface/45 px-3 text-sm text-fg placeholder:text-muted/60 backdrop-blur-md transition focus:border-accent-strong/70 focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:opacity-50 aria-[invalid=true]:border-danger/70';
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...p }, ref) { return <input ref={ref} className={cn(control, 'h-10', className)} {...p} />; });
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...p }, ref) { return <textarea ref={ref} className={cn(control, 'min-h-[84px] py-2', className)} {...p} />; });
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, children, ...p }, ref) { return <select ref={ref} className={cn(control, 'h-10 appearance-none bg-no-repeat pr-8', className)} {...p}>{children}</select>; });

export function Field({ label, error, hint, children, className }: { label: string; error?: string; hint?: string; children: (id: string, aria: { 'aria-invalid'?: boolean; 'aria-describedby'?: string }) => ReactNode; className?: string }) {
  const id = useId();
  const d = error ? `${id}-e` : hint ? `${id}-h` : undefined;
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="block text-[13px] font-medium text-fg/90">{label}</label>
      {children(id, { 'aria-invalid': error ? true : undefined, 'aria-describedby': d })}
      {error ? <p id={`${id}-e`} role="alert" className="text-xs text-danger">{error}</p> : hint ? <p id={`${id}-h`} className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)} className={cn('relative h-6 w-11 shrink-0 rounded-full border transition disabled:opacity-50', checked ? 'border-accent-strong bg-accent' : 'border-line/20 bg-line/10')}>
      <span className={cn('absolute left-0.5 top-0.5 h-[18px] w-[18px] rounded-full transition-transform', checked ? 'translate-x-5 bg-accent-ink' : 'bg-fg/70')} />
    </button>
  );
}

export function Segmented<T extends string | number>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-md border border-line/15 p-0.5">
      {options.map((o) => (
        <button key={String(o.value)} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)} className={cn('h-8 rounded px-3 text-[13px] transition', value === o.value ? 'bg-accent text-accent-ink' : 'text-muted hover:text-fg')}>{o.label}</button>
      ))}
    </div>
  );
}

export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn('animate-pulse rounded-md bg-line/8', className)} />;
export const Spinner = ({ className }: { className?: string }) => <Loader2 aria-label="Loading" className={cn('h-5 w-5 animate-[spin_1s_linear_infinite] text-muted', className)} />;

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-lg border border-dashed border-line/15 px-6 py-14 text-center">
      <svg width="44" height="44" viewBox="0 0 44 44" fill="none" aria-hidden className="mb-4 text-accent-strong/70"><circle cx="22" cy="22" r="20" stroke="currentColor" strokeWidth="1" /><circle cx="22" cy="22" r="11" stroke="currentColor" strokeWidth="1" opacity=".5" /><circle cx="22" cy="22" r="2.5" fill="currentColor" /></svg>
      <h3 className="serif text-xl">{title}</h3>
      {children && <p className="mt-1.5 max-w-sm text-sm text-muted">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-lg border border-danger/30 bg-danger/5 px-6 py-10 text-center">
      <AlertCircle className="h-6 w-6 text-danger" aria-hidden />
      <p className="text-sm">{message}</p>
      {onRetry && <Button size="sm" onClick={onRetry}>Retry</Button>}
    </div>
  );
}

/* Dialog / side panel ------------------------------------------------------ */
export function Dialog({ open, onClose, title, children, footer, variant = 'center' }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; variant?: 'center' | 'panel' }) {
  const ref = useRef<HTMLDivElement>(null);
  const prev = useRef<Element | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    prev.current = document.activeElement;
    const el = ref.current!;
    const focusables = () => Array.from(el.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'));
    (focusables().find((f) => f.dataset.autofocus !== undefined) ?? focusables()[1] ?? focusables()[0])?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); closeRef.current(); }
      if (e.key === 'Tab') { const f = focusables(); if (!f.length) return; const first = f[0], last = f[f.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } }
    };
    document.addEventListener('keydown', key);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = overflow; (prev.current as HTMLElement | null)?.focus?.(); };
  }, [open]);
  if (!open) return null;
  const panel = variant === 'panel';
  return (
    <div className="fixed inset-0 z-50 flex animate-fade" role="presentation">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onClose} />
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className={cn('relative z-10 flex max-h-full flex-col border border-line/15 bg-surface/85 shadow-soft backdrop-blur-2xl', panel ? 'ml-auto mt-auto h-[92dvh] w-full animate-sheet rounded-t-xl sm:mt-0 sm:h-full sm:max-w-[460px] sm:animate-slide sm:rounded-none sm:border-y-0 sm:border-r-0' : 'm-auto w-[calc(100%-2rem)] max-w-md animate-rise rounded-lg')}>
        <div className="flex items-center justify-between border-b border-line/10 px-5 py-4">
          <h2 className="serif text-xl">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1.5 text-muted hover:bg-line/5 hover:text-fg"><X className="h-4 w-4" /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer && <div className="safe-b flex justify-end gap-2 border-t border-line/10 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel = 'Confirm', danger, loading }: { open: boolean; onClose: () => void; onConfirm: () => void; title: string; message: ReactNode; confirmLabel?: string; danger?: boolean; loading?: boolean }) {
  return (
    <Dialog open={open} onClose={onClose} title={title} footer={<><Button onClick={onClose}>Cancel</Button><Button variant={danger ? 'danger' : 'primary'} loading={loading} onClick={onConfirm}>{confirmLabel}</Button></>}>
      <div className="text-sm text-muted">{message}</div>
    </Dialog>
  );
}

/* Popover menu ------------------------------------------------------------- */
export function Popover({ trigger, children, align = 'right', label }: { trigger: (p: { open: boolean; toggle: () => void; ref: React.RefObject<HTMLButtonElement> }) => ReactNode; children: (close: () => void) => ReactNode; align?: 'left' | 'right'; label: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } };
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [open]);
  return (
    <div ref={root} className="relative">
      {trigger({ open, toggle: () => setOpen((o) => !o), ref: btn })}
      {open && <div role="menu" aria-label={label} className={cn('absolute top-full z-40 mt-2 min-w-[220px] animate-rise rounded-lg border border-line/15 bg-elevated/90 p-1.5 shadow-soft backdrop-blur-xl', align === 'right' ? 'right-0' : 'left-0')}>{children(() => setOpen(false))}</div>}
    </div>
  );
}

/* Toasts ------------------------------------------------------------------- */
type Toast = { id: number; kind: 'ok' | 'error'; text: string };
const ToastCtx = createContext<(kind: Toast['kind'], text: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((kind: Toast['kind'], text: string) => {
    const id = Date.now() + Math.random();
    setItems((l) => [...l.slice(-3), { id, kind, text }]);
    setTimeout(() => setItems((l) => l.filter((t) => t.id !== id)), kind === 'error' ? 6000 : 3200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6">
        {items.map((t) => (
          <div key={t.id} role={t.kind === 'error' ? 'alert' : 'status'} className="pointer-events-auto flex max-w-sm animate-rise items-center gap-2.5 rounded-md border border-line/15 bg-elevated/90 px-4 py-2.5 text-sm shadow-soft backdrop-blur-xl">
            {t.kind === 'ok' ? <Check className="h-4 w-4 text-ok" aria-hidden /> : <AlertCircle className="h-4 w-4 text-danger" aria-hidden />}
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function ProgressRing({ value, size = 120, stroke = 6, children }: { value: number; size?: number; stroke?: number; children?: ReactNode }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${Math.round(value * 100)} percent complete`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--line) / 0.1)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--accent-strong))" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, Math.max(0, value)))} className="transition-[stroke-dashoffset] duration-700 ease-out" />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}
