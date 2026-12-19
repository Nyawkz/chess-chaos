import { createClient } from '@supabase/supabase-js';

// These are public client credentials. Never put a service_role key in the browser.
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://fvfijppgdpsabrgdqeke.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_dyNrPNU_VEDz1NJDPVT6xw_byyCvAOF';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});
