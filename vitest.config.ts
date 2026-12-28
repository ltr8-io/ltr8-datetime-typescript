import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // The hub's suite is read whole by each of its files, which takes long on a loaded machine.
    testTimeout: 60_000,
  },
});
