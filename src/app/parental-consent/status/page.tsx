'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui';

type ConsentStatus = {
  status: string;
  guardian_email: string;
  adult_verification_status: string;
  policy_version: string;
  consent_granted_at: string | null;
  adult_verification_available: false;
  account_created: false;
};

const labels: Record<string, string> = {
  pending: 'Waiting for the parent/guardian to open the email link.',
  email_verified: 'Email access confirmed. Parent/guardian review is not yet complete.',
  adult_verification_pending: 'Consent was submitted, but adult identity and guardian relationship verification are still required.',
  consent_granted: 'Consent is recorded.',
  consent_rejected: 'The consent request was rejected.',
  consent_expired: 'The consent link expired. Submit a new request to try again.',
  consent_withdrawn: 'Consent was withdrawn. Consent-dependent processing and account features are restricted.',
};

export default function ParentalConsentStatusPage() {
  const [data, setData] = useState<ConsentStatus | null>(null);
  const [message, setMessage] = useState('Loading consent status…');
  const [busy, setBusy] = useState(false);

  const load = () => fetch('/api/parental-consent/status', { cache: 'no-store' }).then(async (response) => {
    const result = await response.json() as ConsentStatus & { error?: string };
    if (!response.ok) throw new Error(result.error ?? 'Could not load consent status.');
    setData(result);
    setMessage('');
  }).catch((error: unknown) => setMessage(error instanceof Error ? error.message : 'Could not load consent status.'));
  useEffect(() => { void load(); }, []);

  const withdraw = async () => {
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/parental-consent/withdraw', { method: 'POST' });
      const result = await response.json() as { error?: string; notification_sent?: boolean };
      if (!response.ok) throw new Error(result.error ?? 'Could not withdraw consent.');
      setData((current) => current ? { ...current, status: 'consent_withdrawn', consent_granted_at: current.consent_granted_at } : current);
      if (!result.notification_sent) setMessage('Consent was withdrawn, but the email notification could not be sent. Please contact MOMIN support.');
      else setMessage('Consent was withdrawn. The applicable account features are now restricted.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not withdraw consent.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-xl px-4 py-12">
      <section className="card p-7 shadow-soft">
        <p className="mb-3 text-xs font-semibold tracking-[0.3em] text-accent">MOMIN</p>
        <h1 className="serif mb-4 text-3xl">Parent/guardian consent status</h1>
        {message && <p role="status" className="mb-5 text-sm leading-6 text-muted">{message}</p>}
        {data && <>
          <dl className="space-y-3 text-sm">
            <div><dt className="text-muted">Status</dt><dd className="mt-1 text-fg">{labels[data.status] ?? data.status}</dd></div>
            <div><dt className="text-muted">Parent/guardian email</dt><dd className="mt-1 text-fg">{data.guardian_email}</dd></div>
            <div><dt className="text-muted">Policy version</dt><dd className="mt-1 text-fg">{data.policy_version}</dd></div>
            <div><dt className="text-muted">Consent granted</dt><dd className="mt-1 text-fg">{data.consent_granted_at ? new Date(data.consent_granted_at).toLocaleString() : 'Not granted'}</dd></div>
          </dl>
          <p className="mt-5 rounded-md border border-accent/30 p-4 text-sm leading-6 text-muted">
            Email ownership does not prove a parent’s identity, age or relationship. Adult verification is not configured, so a minor account cannot currently be activated.
          </p>
          {['pending', 'email_verified', 'adult_verification_pending', 'consent_granted'].includes(data.status) &&
            <Button className="mt-5" disabled={busy} loading={busy} onClick={withdraw}>Withdraw consent / cancel request</Button>}
          <p className="mt-5 text-sm text-muted">Questions? <a className="text-accent underline" href="mailto:mohammedsalmanfawaz@gmail.com">Contact MOMIN</a>.</p>
        </>}
        <Link href="/" className="mt-6 inline-block text-sm text-accent underline">Return to MOMIN</Link>
      </section>
    </main>
  );
}
