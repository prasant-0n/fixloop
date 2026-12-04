import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/modules/**/*.test.ts', 'src/shared/**/*.test.ts'],
    exclude: ['src/integration/**'],
    environment: 'node',
  },
});
