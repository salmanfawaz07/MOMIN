import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { validatePublicEnvironment } from '@/lib/env';

// `await` works on both Next 14 (sync cookies()) and Next 15/16 (async cookies()).
export async function createClient() {
  const { supabaseUrl, supabaseAnonKey } = validatePublicEnvironment();
  const store = await cookies();
  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(list: { name: string; value: string; options?: any }[]) {
        try { list.forEach(({ name, value, options }) => store.set(name, value, options)); } catch { /* called from a Server Component: middleware refreshes the session */ }
      },
    },
  });
}
