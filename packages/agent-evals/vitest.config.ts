import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // tasks/*/acceptance.test.ts runs inside an eval clone, never here.
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
