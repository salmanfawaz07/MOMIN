'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

export default function VerifyParentConsentPage() {
  const [token, setToken] = useState<string | null>(null);
  const [message, setMessage] = useState('Open the secure consent link from your email.');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    const linkToken = url.searchParams.get('token');
    window.history.replaceState({}, '', '/parental-consent/verify');
    if (!linkToken) {
      setMessage('This consent link is missing or invalid. Ask the child to request a new link.');
      return;
    }
    setToken(linkToken);
    setMessage('Continue to review the request. Opening this page has not used the link.');
  }, []);

  const verify = async () => {
    if (!token) return;
    setBusy(true);
    try {
      const response = await fetch('/api/parental-consent/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token }),
        cache: 'no-store',
      });
      const result = await response.json() as { error?: string };
      if (response.ok) window.location.replace('/parental-consent/review');
      else setMessage(result.error ?? 'This link is invalid, expired or already used.');
    } catch {
      setMessage('We could not verify this link. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-xl px-4 py-12">
      <section className="card p-7 shadow-soft">
        <p className="mb-3 text-xs font-semibold tracking-[0.3em] text-accent">MOMIN</p>
        <h1 className="serif mb-4 text-3xl">Parent/guardian consent</h1>
        <p role="status" className="text-sm leading-6 text-muted">{message}</p>
        {token && <button type="button" disabled={busy} onClick={verify} className="mt-5 h-10 rounded-md bg-accent-strong px-4 text-sm font-medium text-accent-ink disabled:opacity-50">
          {busy ? 'Verifying…' : 'Continue to review'}
        </button>}
        <p className="mt-5 text-xs leading-5 text-muted">
          This link can confirm access to the email address only. It does not establish adult identity or a parent/legal-guardian relationship.
        </p>
        <Link href="/privacy" className="mt-5 inline-block text-sm text-accent underline">Privacy Policy</Link>
      </section>
    </main>
  );
}
