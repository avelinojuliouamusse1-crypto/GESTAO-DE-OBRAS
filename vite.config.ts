import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

export default defineConfig({
  plugins: [preact()],
  build: { cssMinify: false }, // o servidor comprime com gzip
  server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:8750' } },
});
