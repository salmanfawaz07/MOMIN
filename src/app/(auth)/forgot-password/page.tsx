'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { siteUrl } from '@/components/auth-bits';
import { Button, Field, Input } from '@/components/ui';
import { emailSchema } from '@/lib/schemas.ts';
import { createClient } from '@/lib/supabase/client';

const schema = z.object({ email: emailSchema });
export default function Page() {
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const submit = async ({ email }: z.infer<typeof schema>) => {
    setError(null);
    const { error } = await createClient().auth.resetPasswordForEmail(email, { redirectTo: `${siteUrl()}/auth/callback?next=/reset-password` });
    if (error && error.status === 429) { setError('Too many attempts. Please wait a moment and try again.'); return; }
    setDone(true); // identical response whether or not the account exists
  };
  return (
    <div className="card p-7 shadow-soft">
      <h1 className="serif mb-6 text-3xl">Reset password</h1>
      {done ? (
        <p role="status" className="text-sm text-muted">If an account exists for that address, a reset link is on its way.</p>
      ) : (
        <form onSubmit={handleSubmit(submit)} noValidate className="space-y-4">
          <Field label="Email" error={errors.email?.message}>{(id, a) => <Input id={id} type="email" autoComplete="email" {...a} {...register('email')} />}</Field>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <Button type="submit" variant="primary" className="w-full" loading={isSubmitting}>Send reset link</Button>
        </form>
      )}
      <p className="mt-5 text-sm"><Link href="/login" className="text-accent hover:underline">Login</Link></p>
    </div>
  );
}
