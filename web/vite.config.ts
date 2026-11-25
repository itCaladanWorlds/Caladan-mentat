import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { localApi } from './dev/local-api.ts';

// Relative base and hash routing: the build works on GitHub Pages or any static host, under any path.
// localApi: dev-server-only endpoints (brain snapshot, local agent runs); not part of any build.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), localApi()],
  server: { port: 5173, strictPort: true },
});
