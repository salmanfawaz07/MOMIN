'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { PasswordInput, safeNext, siteUrl } from '@/components/auth-bits';
import { Button, Field, Input, useToast } from '@/components/ui';
import { loginSchema } from '@/lib/schemas.ts';
import { createClient } from '@/lib/supabase/client';

type V = z.infer<typeof loginSchema>;

function Form() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const [error, setError] = useState<string | null>(params.get('error') ? 'That link is invalid or has expired. Please try again.' : null);
  const [unverified, setUnverified] = useState(false);
  const { register, handleSubmit, getValues, formState: { errors, isSubmitting } } = useForm<V>({ resolver: zodResolver(loginSchema) });

  const submit = async (v: V) => {
    setError(null); setUnverified(false);
    const { error } = await createClient().auth.signInWithPassword(v);
    if (error) {
      if (/confirm/i.test(error.message)) { setUnverified(true); setError('Please verify your email address before signing in.'); }
      else if (error.status === 429) setError('Too many attempts. Please wait a moment and try again.');
      else setError('Incorrect email or password.');
      return;
    }
    router.replace(safeNext(params.get('next')));
    router.refresh();
  };
  const resend = async () => {
    const { error } = await createClient().auth.resend({ type: 'signup', email: getValues('email'), options: { emailRedirectTo: `${siteUrl()}/auth/callback?next=/onboarding` } });
    error ? toast('error', 'Could not send the email. Try again shortly.') : toast('ok', 'Verification email sent');
  };
  return (
    <div className="card p-7 shadow-soft">
      <h1 className="serif mb-6 text-3xl">Login</h1>
      <form onSubmit={handleSubmit(submit)} noValidate className="space-y-4">
        <Field label="Email" error={errors.email?.message}>{(id, a) => <Input id={id} type="email" autoComplete="email" inputMode="email" {...a} {...register('email')} />}</Field>
        <Field label="Password" error={errors.password?.message}>{(id, a) => <PasswordInput id={id} autoComplete="current-password" {...a} {...register('password')} />}</Field>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        {unverified && <button type="button" onClick={resend} className="text-sm text-accent underline underline-offset-4">Resend verification email</button>}
        <Button type="submit" variant="primary" className="w-full" loading={isSubmitting}>Login</Button>
      </form>
      <div className="mt-5 flex items-center justify-between text-sm text-muted">
        <Link href="/forgot-password" className="hover:text-fg">Forgot password?</Link>
        <Link href="/register" className="text-accent hover:underline">Sign Up</Link>
      </div>
    </div>
  );
}
export default function Page() { return <Suspense><Form /></Suspense>; }
