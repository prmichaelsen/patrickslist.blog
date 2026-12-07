import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    // Only run vitest-native tests; tests/ contains Playwright specs
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
})
