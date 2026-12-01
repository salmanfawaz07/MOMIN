'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { PasswordInput } from '@/components/auth-bits';
import { Button, Field, Spinner, useToast } from '@/components/ui';
import { resetSchema } from '@/lib/schemas.ts';
import { createClient } from '@/lib/supabase/client';

type V = z.infer<typeof resetSchema>;
export default function Page() {
  const router = useRouter();
  const toast = useToast();
  const [ready, setReady] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<V>({ resolver: zodResolver(resetSchema) });
  useEffect(() => { createClient().auth.getUser().then(({ data }) => setReady(!!data.user)); }, []);
  const submit = async (v: V) => {
    setError(null);
    const { error } = await createClient().auth.updateUser({ password: v.password });
    if (error) { setError(error.message.toLowerCase().includes('same') ? 'Choose a password you have not used before.' : 'Could not update the password. Request a new reset link and try again.'); return; }
    toast('ok', 'Password updated');
    router.replace('/home'); router.refresh();
  };
  if (ready === null) return <div className="flex justify-center py-10"><Spinner /></div>;
  if (!ready) return (
    <div className="card p-7 shadow-soft" role="alert">
      <h1 className="serif mb-3 text-3xl">Link expired</h1>
      <p className="text-sm text-muted">This reset link is invalid or has expired.</p>
      <Link href="/forgot-password" className="mt-5 inline-block text-sm text-accent hover:underline">Request a new link</Link>
    </div>
  );
  return (
    <div className="card p-7 shadow-soft">
      <h1 className="serif mb-6 text-3xl">New password</h1>
      <form onSubmit={handleSubmit(submit)} noValidate className="space-y-4">
        <Field label="Password" error={errors.password?.message}>{(id, a) => <PasswordInput id={id} autoComplete="new-password" {...a} {...register('password')} />}</Field>
        <Field label="Confirm password" error={errors.confirm?.message}>{(id, a) => <PasswordInput id={id} autoComplete="new-password" {...a} {...register('confirm')} />}</Field>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <Button type="submit" variant="primary" className="w-full" loading={isSubmitting}>Save password</Button>
      </form>
    </div>
  );
}
