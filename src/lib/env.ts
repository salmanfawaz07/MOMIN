import 'server-only';

export function requireServerEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Required server environment variable ${name} is not configured`);
  return value;
}

export function validatePublicEnvironment() {
  return {
    supabaseUrl: requireServerEnv('NEXT_PUBLIC_SUPABASE_URL'),
    supabaseAnonKey: requireServerEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
  };
}
