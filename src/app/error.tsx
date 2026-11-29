'use client';
import { Button } from '@/components/ui';
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center"><p className="text-sm text-muted">Something went wrong.</p><Button onClick={reset}>Retry</Button></div>;
}
