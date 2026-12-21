import { LocalBroadcastAdapter } from './localAdapter';
import { SupabaseAdapter } from './supabaseAdapter';
import type { CasinoBackend } from './types';

let cachedBackend: CasinoBackend | null = null;

export function getCasinoBackend(): CasinoBackend {
  if (cachedBackend) return cachedBackend;

  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

  if (url && anonKey && url.trim() !== '' && anonKey.trim() !== '') {
    cachedBackend = new SupabaseAdapter(url.trim(), anonKey.trim());
  } else {
    cachedBackend = new LocalBroadcastAdapter();
  }

  return cachedBackend;
}

export * from './types';
