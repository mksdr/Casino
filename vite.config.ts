import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function assertPublicSupabaseKey(key: string): void {
  if (key.startsWith('sb_secret_')) {
    throw new Error('Refusing to expose a Supabase secret key to the browser bundle.');
  }
  const parts = key.split('.');
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
        role?: string;
      };
      if (payload.role === 'service_role') {
        throw new Error('Refusing to expose a Supabase service_role key to the browser bundle.');
      }
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('Refusing to expose')) {
        throw error;
      }
    }
  }
}

export default defineConfig(({ mode }) => {
  const define: Record<string, string> = {};

  if (mode !== 'test') {
    const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env };
    const fallbackUrl = env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const fallbackKey = (
      env.VITE_SUPABASE_PUBLISHABLE_KEY ||
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      ''
    ).trim();

    if (fallbackKey) {
      assertPublicSupabaseKey(fallbackKey);
    }
    if (!env.VITE_SUPABASE_URL?.trim() && fallbackUrl) {
      define['import.meta.env.VITE_SUPABASE_URL'] = JSON.stringify(fallbackUrl);
    }
    if (!env.VITE_SUPABASE_ANON_KEY?.trim() && fallbackKey) {
      define['import.meta.env.VITE_SUPABASE_ANON_KEY'] = JSON.stringify(fallbackKey);
    }
  }

  return {
    plugins: [react(), tailwindcss()],
    define,
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts'],
    },
  };
});
