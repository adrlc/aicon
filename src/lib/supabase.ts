import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

/**
 * Checks if Supabase credentials are properly provided in environment variables.
 */
export const isSupabaseConfigured = (): boolean => {
  return Boolean(supabaseUrl && supabasePublishableKey);
};

/**
 * Validates Supabase environment variables and throws a clear error if missing.
 */
export const getSupabaseConfig = () => {
  if (!supabaseUrl || !supabasePublishableKey) {
    const missing: string[] = [];
    if (!supabaseUrl) missing.push('VITE_SUPABASE_URL');
    if (!supabasePublishableKey) missing.push('VITE_SUPABASE_PUBLISHABLE_KEY');
    throw new Error(
      `[Supabase Configuration Error] Missing environment variable(s): ${missing.join(', ')}. ` +
      `Please configure them in your .env file.`
    );
  }
  return { supabaseUrl, supabasePublishableKey };
};

if (!isSupabaseConfigured()) {
  console.warn(
    '[Supabase Config Warning] VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY is not defined. ' +
    'Supabase client initialized with placeholder config. Do not use for database queries without setting environment variables.'
  );
}

// Initialize Supabase Client using standard Publishable/Anon key
export const supabase: SupabaseClient = createClient(
  supabaseUrl || 'https://unconfigured.supabase.co',
  supabasePublishableKey || 'unconfigured-key'
);
