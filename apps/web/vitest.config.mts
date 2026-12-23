import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    // The real package throws outside a React Server Components build.
    alias: { 'server-only': fileURLToPath(new URL('./test/server-only.ts', import.meta.url)) },
  },
  test: {
    environment: 'jsdom',
    // As in the other packages: a busy CI runner needs several times longer than a laptop.
    testTimeout: 30_000,
    setupFiles: ['./vitest.setup.ts'],
    // The design system ships TypeScript source, so Vite has to transform it.
    server: { deps: { inline: ['@open-lms/maker-ui'] } },
  },
});
