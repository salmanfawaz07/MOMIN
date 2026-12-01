import { Wordmark } from '@/components/brand';
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-[100dvh] flex-col" style={{ background: 'radial-gradient(900px 600px at 85% 0%, rgb(var(--line) / .04), transparent 60%), radial-gradient(800px 600px at 0% 100%, rgb(var(--line) / .025), transparent 65%), rgb(var(--bg))' }}>
      <header className="safe-t px-6 py-6 sm:px-12"><Wordmark /></header>
      <main className="flex flex-1 items-center justify-center px-4 pb-16"><div className="w-full max-w-[400px] animate-rise">{children}</div></main>
    </div>
  );
}
