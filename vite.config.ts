import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

function assertPublicSupabaseKey(key: string, source: string): void {
  if (key.startsWith('sb_secret_')) {
    throw new Error(`Refusing to expose a Supabase secret key (${source}) to the browser bundle.`);
  }
  const parts = key.split('.');
  if (parts.length === 3) {
    let payload: { role?: unknown };
    try {
      payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
        role?: unknown;
      };
    } catch {
      return;
    }
    if (typeof payload.role === 'string' && payload.role !== 'anon') {
      throw new Error(
        `Refusing to expose a privileged Supabase JWT key (${source}, role=${payload.role}) to the browser bundle.`,
      );
    }
  }
}

export default defineConfig(({ mode }) => {
  const define: Record<string, string> = {};

  if (mode !== 'test') {
    const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env };
    for (const [envName, rawValue] of Object.entries(env)) {
      const value = rawValue?.trim();
      if (envName.startsWith('VITE_SUPABASE_') && envName !== 'VITE_SUPABASE_URL' && value) {
        assertPublicSupabaseKey(value, envName);
      }
    }

    const directUrl = env.VITE_SUPABASE_URL?.trim() ?? '';
    const directAnonKey = env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';
    const fallbackUrl = env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '';
    const fallbackKey =
      env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
      env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
      '';

    if (!directAnonKey && fallbackKey) {
      assertPublicSupabaseKey(fallbackKey, 'Supabase fallback key');
    }
    if (!directUrl && fallbackUrl) {
      define['import.meta.env.VITE_SUPABASE_URL'] = JSON.stringify(fallbackUrl);
    }
    if (!directAnonKey && fallbackKey) {
      define['import.meta.env.VITE_SUPABASE_ANON_KEY'] = JSON.stringify(fallbackKey);
    }
  }

  return {
    plugins: [react(), tailwindcss()],
    define,
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts'],
      pool: 'threads',
      coverage: {
        provider: 'v8',
        include: ['src/**/*.{ts,tsx}', 'supabase/functions/_shared/engine/**/*.ts'],
        exclude: ['**/*.test.{ts,tsx}', '**/*.d.ts', 'src/adapters/database.types.ts'],
        reporter: ['text-summary', 'lcov'],
      },
    },
  };
});
