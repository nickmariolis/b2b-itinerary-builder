import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    // Integration tests spin up an in-process PGlite per suite; keep them serial.
    fileParallelism: false,
  },
});
