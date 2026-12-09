'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button, Input } from '@/components/ui';

type RequestState = {
  child_date_of_birth: string;
  guardian_name: string;
  relationship: 'parent' | 'legal_guardian';
  status: string;
  adult_verification_status: string;
  policy_version: string;
};

export default function ParentConsentReviewPage() {
  const [request, setRequest] = useState<RequestState | null>(null);
  const [guardianName, setGuardianName] = useState('');
  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('Loading the consent request…');

  useEffect(() => {
    fetch('/api/parental-consent/parent', { cache: 'no-store' }).then(async (response) => {
      const value = await response.json() as RequestState & { error?: string };
      if (!response.ok) throw new Error(value.error ?? 'Could not load this request.');
      setRequest(value);
      setGuardianName(value.guardian_name);
      setMessage('');
    }).catch((error: unknown) => setMessage(error instanceof Error ? error.message : 'Could not load this request.'));
  }, []);

  const decide = async (decision: 'grant' | 'reject') => {
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/parental-consent/parent', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          decision,
          guardian_name: guardianName,
          terms_accepted: terms,
          privacy_acknowledged: privacy,
          policy_version: '2026-12-10',
        }),
      });
      const result = await response.json() as { status?: string; message?: string; error?: string };
      if (!response.ok) throw new Error(result.error ?? 'Could not save your decision.');
      setRequest((current) => current ? { ...current, status: result.status ?? current.status } : current);
      setMessage(result.message ?? 'Your decision has been recorded.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save your decision.');
    } finally {
      setBusy(false);
    }
  };

  const withdraw = async () => {
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/parental-consent/withdraw', { method: 'POST' });
      const result = await response.json() as { error?: string; notification_sent?: boolean };
      if (!response.ok) throw new Error(result.error ?? 'Could not withdraw consent.');
      setRequest((current) => current ? { ...current, status: 'consent_withdrawn' } : current);
      setMessage(result.notification_sent
        ? 'Consent was withdrawn and applicable account access is restricted.'
        : 'Consent was withdrawn, but the notification could not be sent. Please contact MOMIN support.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not withdraw consent.');
    } finally {
      setBusy(false);
    }
  };

  const reviewable = request?.status === 'email_verified';
  return (
    <main className="mx-auto max-w-2xl px-4 py-12">
      <section className="card p-7 shadow-soft">
        <p className="mb-3 text-xs font-semibold tracking-[0.3em] text-accent">MOMIN</p>
        <h1 className="serif mb-4 text-3xl">Parent/guardian consent review</h1>
        {message && <p role="status" className="mb-5 text-sm leading-6 text-muted">{message}</p>}
        {request && <>
          <div className="space-y-3 rounded-md border border-line/20 bg-elevated p-4 text-sm">
            <p><span className="text-muted">Child’s date of birth:</span> {request.child_date_of_birth}</p>
            <p><span className="text-muted">Relationship provided:</span> {request.relationship === 'parent' ? 'Parent' : 'Legal Guardian'}</p>
          </div>
          <div className="my-6 space-y-3 text-sm leading-6 text-muted">
            <p>MOMIN is a free Islamic lifestyle and personal habit platform. Depending on features used, it processes account and profile details, date of birth, personal activity, Community content and technical/security information.</p>
            <p>Community posts are visible to other users according to the feature’s audience. Direct messages are private between the participants, but may be reviewed where needed for reports, safety, security or legal obligations. Users can report or block others; MOMIN may moderate or restrict content and accounts.</p>
            <p>By granting consent, you confirm that you are the child’s parent or legal guardian and agree to the Terms and acknowledge the Privacy Policy on their behalf. You may withdraw consent by contacting <a className="text-accent underline" href="mailto:mohammedsalmanfawaz@gmail.com">mohammedsalmanfawaz@gmail.com</a>. Withdrawal restricts consent-dependent account access; data handling remains subject to applicable retention obligations.</p>
            <p className="font-medium text-fg">Email access alone does not verify your identity, age or relationship to the child. MOMIN has no adult identity/age verification provider connected. Submitting consent here will therefore leave the request pending and will not create or activate an account.</p>
            <p>Review the <Link href="/terms" target="_blank" className="text-accent underline">Terms of Service</Link> and <Link href="/privacy" target="_blank" className="text-accent underline">Privacy Policy</Link> (version {request.policy_version}).</p>
          </div>
          {reviewable && <div className="space-y-4">
            <label className="block text-sm text-muted">
              Your full name
              <Input className="mt-1" autoComplete="name" maxLength={160} value={guardianName} onChange={(event) => setGuardianName(event.target.value)} />
            </label>
            <label className="flex items-start gap-2.5 text-sm text-muted">
              <input type="checkbox" className="mt-1 h-4 w-4 accent-[rgb(185_154_80)]" checked={terms} onChange={(event) => setTerms(event.target.checked)} />
              <span>I have reviewed and agree to the Terms of Service on the child’s behalf.</span>
            </label>
            <label className="flex items-start gap-2.5 text-sm text-muted">
              <input type="checkbox" className="mt-1 h-4 w-4 accent-[rgb(185_154_80)]" checked={privacy} onChange={(event) => setPrivacy(event.target.checked)} />
              <span>I have reviewed and acknowledge the Privacy Policy on the child’s behalf.</span>
            </label>
            <div className="flex flex-wrap gap-3">
              <Button variant="primary" disabled={busy || !terms || !privacy || guardianName.trim().length < 2} loading={busy} onClick={() => decide('grant')}>Submit consent</Button>
              <Button disabled={busy} onClick={() => decide('reject')}>Reject request</Button>
            </div>
          </div>}
        </>}
        {request?.status === 'adult_verification_pending' && <p className="rounded-md border border-accent/30 p-4 text-sm leading-6 text-muted">Your email access and consent submission were recorded. Adult identity and guardian relationship have not been verified. No child account is active.</p>}
        {request?.status === 'consent_rejected' && <p role="status" className="text-sm text-muted">This request was rejected. No child account was created.</p>}
        {request?.status === 'consent_withdrawn' && <p role="status" className="text-sm text-muted">Consent was withdrawn. Applicable processing and account features are restricted.</p>}
        {['adult_verification_pending', 'consent_granted'].includes(request?.status ?? '') &&
          <Button className="mt-5" disabled={busy} loading={busy} onClick={withdraw}>Withdraw consent</Button>}
      </section>
    </main>
  );
}
