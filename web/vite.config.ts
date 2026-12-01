/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:8080', changeOrigin: false },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    // e2e/ belongs to Playwright.
    include: ['src/**/*.test.{ts,tsx}'],
    // Above asyncUtilTimeout (5 s) so a slow wait fails with its own message, not a test timeout.
    testTimeout: 15000,
  },
});
