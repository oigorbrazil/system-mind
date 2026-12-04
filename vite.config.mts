import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

const root = import.meta.dirname;

// CSP só no build; o servidor de desenvolvimento precisa de scripts inline do HMR.
const csp: Plugin = {
  name: 'system-mind-csp',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace(
      '<meta charset="UTF-8" />',
      `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'" />`,
    ),
};

export default defineConfig({
  root: resolve(root, 'src/renderer'),
  base: './',
  plugins: [react(), csp],
  // Mesmo atalho de importação do shadcn: @/components/ui/…, @/lib/utils.
  resolve: { alias: { '@': resolve(root, 'src/renderer') } },
  build: { outDir: resolve(root, 'dist'), emptyOutDir: true },
  server: { port: 5199, strictPort: true },
  preview: { port: 4173, strictPort: true },
  test: { root, include: ['tests/**/*.test.ts'], environment: 'node' },
} as any);
