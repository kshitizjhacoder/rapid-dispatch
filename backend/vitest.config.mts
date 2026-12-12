import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: ['tests/unit/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        test: {
          name: 'integration',
          include: ['tests/integration/**/*.test.ts'],
          environment: 'node',
          // Creates a fresh test database, runs migrations and seeds once per run.
          globalSetup: ['tests/setup/globalSetup.ts'],
          // Test files share one database, so run them one at a time.
          fileParallelism: false,
          testTimeout: 15_000,
        },
      },
    ],
  },
});
