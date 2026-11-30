import react from '@vitejs/plugin-react';
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    host: '0.0.0.0',
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2020',
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.js'],
    css: true,
    clearMocks: true,
    restoreMocks: true,
    exclude: [...configDefaults.exclude, 'tests/sandbox/**'],
  },
});
