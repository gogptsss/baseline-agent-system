import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/sandbox/**/*.test.mjs'],
    pool: 'forks',
    testTimeout: 15000,
    hookTimeout: 15000,
  },
});
