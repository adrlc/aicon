import { isSupabaseConfigured, getSupabaseConfig } from './supabase';

export interface SupabaseHealthResult {
  configured: boolean;
  reachable: boolean;
  httpStatus: number | null;
  message: string;
}

/**
 * Performs a diagnostic health check against the Supabase Auth health endpoint.
 * Ensures credentials and sensitive data are never leaked in error messages or logs.
 */
export async function checkSupabaseHealth(timeoutMs: number = 10000): Promise<SupabaseHealthResult> {
  if (!isSupabaseConfigured()) {
    return {
      configured: false,
      reachable: false,
      httpStatus: null,
      message: 'Supabase configuration environment variables (VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY) are missing.'
    };
  }

  let supabaseUrl: string;
  let supabasePublishableKey: string;

  try {
    const config = getSupabaseConfig();
    supabaseUrl = config.supabaseUrl;
    supabasePublishableKey = config.supabasePublishableKey;
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : 'Unknown configuration error';
    return {
      configured: false,
      reachable: false,
      httpStatus: null,
      message: `Configuration error: ${errMsg}`
    };
  }

  const cleanUrl = supabaseUrl.replace(/\/+$/, '');
  const healthEndpoint = `${cleanUrl}/auth/v1/health`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(healthEndpoint, {
      method: 'GET',
      headers: {
        'apikey': supabasePublishableKey
      },
      signal: controller.signal
    });

    clearTimeout(timer);

    if (response.ok) {
      return {
        configured: true,
        reachable: true,
        httpStatus: response.status,
        message: `Supabase Auth health check passed with HTTP status ${response.status}.`
      };
    } else {
      return {
        configured: true,
        reachable: true,
        httpStatus: response.status,
        message: `Supabase Auth health endpoint responded with HTTP status ${response.status}.`
      };
    }
  } catch (error: unknown) {
    clearTimeout(timer);

    if (error instanceof Error && error.name === 'AbortError') {
      return {
        configured: true,
        reachable: false,
        httpStatus: null,
        message: `Supabase Auth health check request timed out after ${timeoutMs / 1000} seconds.`
      };
    }

    const errDetail = error instanceof Error ? error.message : 'Network failure';
    return {
      configured: true,
      reachable: false,
      httpStatus: null,
      message: `Failed to reach Supabase Auth health endpoint: ${errDetail}`
    };
  }
}
