import { defineConfig } from 'vitest/config';
import { TEST_WORKERS } from './tests/global-setup.ts';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    globalSetup: 'tests/global-setup.ts',
    // Each worker gets its own database, named <test database>_<worker number>.
    maxWorkers: TEST_WORKERS,
  },
});
