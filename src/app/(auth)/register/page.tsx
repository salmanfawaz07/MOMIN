'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { PasswordInput, siteUrl } from '@/components/auth-bits';
import { Button, Field, Input, useToast } from '@/components/ui';
import { registerSchema } from '@/lib/schemas.ts';
import { createClient } from '@/lib/supabase/client';
import { ageFromDateOfBirth } from '@/lib/age';

type V = z.infer<typeof registerSchema>;

export default function Page() {
  const router = useRouter();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<V>({ resolver: zodResolver(registerSchema), defaultValues: { terms: false, privacy: false } });
  const dateOfBirth = watch('date_of_birth') ?? '';
  const calculatedAge = ageFromDateOfBirth(dateOfBirth);
  useEffect(() => { if (cooldown <= 0) return; const t = setTimeout(() => setCooldown((c) => c - 1), 1000); return () => clearTimeout(t); }, [cooldown]);

  const submit = async (v: V) => {
    setError(null);
    if (calculatedAge !== null && calculatedAge < 18) {
      const response = await fetch('/api/parental-consent/request', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          date_of_birth: v.date_of_birth,
          guardian_name: v.guardian_name,
          guardian_email: v.guardian_email,
          relationship: v.relationship,
        }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) { setError(result.error ?? 'Could not create the guardian consent request.'); return; }
      router.push('/parental-consent/status');
      return;
    }
    if (calculatedAge === null || !v.email || !v.password || !v.display_name) {
      setError('Enter a valid date of birth and complete the adult registration fields.');
      return;
    }
    const { data, error } = await createClient().auth.signUp({ email: v.email, password: v.password, options: { data: { display_name: v.display_name, terms_accepted: true, privacy_acknowledged: true, date_of_birth: v.date_of_birth }, emailRedirectTo: `${siteUrl()}/auth/callback?next=/onboarding` } });
    if (error) { setError(error.status === 429 ? 'Too many attempts. Please wait a moment and try again.' : error.message.includes('Password') ? error.message : 'We could not create the account. Please check your details and try again.'); return; }
    if (data.session) {
      const sb = createClient();
      await sb.from('profiles').update({ terms_accepted_at: new Date().toISOString() }).eq('id', data.user!.id);
      router.replace('/onboarding'); router.refresh(); return;
    }
    setSent(v.email); setCooldown(30);
  };
  const resend = async () => {
    if (!sent || cooldown > 0) return;
    const { error } = await createClient().auth.resend({ type: 'signup', email: sent, options: { emailRedirectTo: `${siteUrl()}/auth/callback?next=/onboarding` } });
    if (error) toast('error', 'Could not send the email. Try again shortly.'); else { toast('ok', 'Verification email sent'); setCooldown(30); }
  };

  if (sent) return (
    <div className="card p-7 shadow-soft" role="status">
      <h1 className="serif mb-3 text-3xl">Verify your email</h1>
      <p className="text-sm text-muted">A verification link was sent to <span className="text-fg">{sent}</span>.</p>
      <div className="mt-6 flex items-center justify-between">
        <Button onClick={resend} disabled={cooldown > 0}>{cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend email'}</Button>
        <Link href="/login" className="text-sm text-accent hover:underline">Login</Link>
      </div>
    </div>
  );
  return (
    <div className="card p-7 shadow-soft">
      <h1 className="serif mb-6 text-3xl">Sign Up</h1>
      <form onSubmit={handleSubmit(submit)} noValidate className="space-y-4">
        <Field label="Date of birth" error={errors.date_of_birth?.message} hint={calculatedAge === null ? 'Used to determine the appropriate registration and consent steps.' : `Calculated age: ${calculatedAge}`}>{(id, a) => <Input id={id} type="date" max={new Date().toISOString().slice(0, 10)} autoComplete="bday" {...a} {...register('date_of_birth')} />}</Field>
        {calculatedAge !== null && calculatedAge >= 18 ? <>
        <Field label="Display name" error={errors.display_name?.message}>{(id, a) => <Input id={id} autoComplete="name" {...a} {...register('display_name')} />}</Field>
        <Field label="Email" error={errors.email?.message}>{(id, a) => <Input id={id} type="email" autoComplete="email" inputMode="email" {...a} {...register('email')} />}</Field>
        <Field label="Password" error={errors.password?.message} hint="8–72 characters">{(id, a) => <PasswordInput id={id} autoComplete="new-password" {...a} {...register('password')} />}</Field>
        <Field label="Confirm password" error={errors.confirm?.message}>{(id, a) => <PasswordInput id={id} autoComplete="new-password" {...a} {...register('confirm')} />}</Field>
        <div>
          <label className="flex items-start gap-2.5 text-sm text-muted">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[rgb(185_154_80)]" {...register('terms')} />
            <span>I accept the <Link href="/terms" target="_blank" className="text-fg underline underline-offset-4">Terms</Link> and <Link href="/privacy" target="_blank" className="text-fg underline underline-offset-4">Privacy</Link></span>
          </label>
          {errors.terms && <p role="alert" className="mt-1.5 text-xs text-danger">{errors.terms.message}</p>}
        </div>
        <div>
          <label className="flex items-start gap-2.5 text-sm text-muted">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[rgb(185_154_80)]" {...register('privacy')} />
            <span>I acknowledge the <Link href="/privacy" target="_blank" className="text-fg underline underline-offset-4">Privacy Notice</Link></span>
          </label>
          {errors.privacy && <p role="alert" className="mt-1.5 text-xs text-danger">{errors.privacy.message}</p>}
        </div>
        </> : calculatedAge !== null && calculatedAge < 18 ? <>
          <div className="rounded-md border border-accent/30 bg-elevated p-4 text-sm leading-6 text-muted">
            Because you are under 18, a parent or legal guardian must provide consent before MOMIN can process your personal information and activate the applicable account features. No MOMIN account will be created during this request. A parent email link alone does not verify adult identity or the parent/guardian relationship.
          </div>
          <Field label="Parent/guardian full name" error={errors.guardian_name?.message}>{(id, a) => <Input id={id} autoComplete="name" maxLength={160} {...a} {...register('guardian_name')} />}</Field>
          <Field label="Parent/guardian email" error={errors.guardian_email?.message}>{(id, a) => <Input id={id} type="email" autoComplete="email" maxLength={320} {...a} {...register('guardian_email')} />}</Field>
          <Field label="Relationship" error={errors.relationship?.message}>{(id, a) => <select id={id} className="h-10 w-full rounded-md border border-line/20 bg-surface px-3 text-sm text-fg" {...a} {...register('relationship')}><option value="">Choose one</option><option value="parent">Parent</option><option value="legal_guardian">Legal Guardian</option></select>}</Field>
        </> : null}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        {calculatedAge !== null && <Button type="submit" variant="primary" className="w-full" loading={isSubmitting}>{calculatedAge < 18 ? 'Request parent/guardian consent' : 'Sign Up'}</Button>}
      </form>
      <p className="mt-5 text-sm text-muted"><Link href="/login" className="text-accent hover:underline">Login</Link></p>
    </div>
  );
}
