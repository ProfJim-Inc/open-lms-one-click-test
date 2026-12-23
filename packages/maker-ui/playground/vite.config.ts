import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// Dev-only visual playground for @open-lms/maker-ui; never published or exported.
const here = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: here('.'),
  esbuild: { jsx: 'automatic' },
  resolve: { dedupe: ['react', 'react-dom', '@emotion/react', '@emotion/styled', '@mui/material'] },
  server: { port: 6106, strictPort: true },
  build: { outDir: here('dist'), emptyOutDir: true },
});
