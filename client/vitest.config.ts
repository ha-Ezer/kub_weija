import { defineConfig } from 'vitest/config';

/** Minimal Vitest config (kept separate from `vite.config.ts` to avoid duplicate Vite type trees). */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    passWithNoTests: true,
  },
});
