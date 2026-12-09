import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { requireServerEnv, validatePublicEnvironment } from '@/lib/env';
/** Service-role client. Server-only: never import from client components. */
export const createAdminClient = () => {
  const key = requireServerEnv('SUPABASE_SERVICE_ROLE_KEY');
  const { supabaseUrl } = validatePublicEnvironment();
  return createClient(supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } });
};
