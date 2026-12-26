/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/domain/**/*.ts'],
      exclude: ['**/*.test.ts', '**/*.d.ts'],
      reporter: ['text', 'html'],
      thresholds: { perFile: true, lines: 95, branches: 85, functions: 100, statements: 95 },
    },
    // Vitest v4 projects: split UI tests (global pokeapiService mock) from
    // service-layer tests (real pokeapiService implementation).
    projects: ['./vitest.ui.config.ts', './vitest.services.config.ts'],
  },
});
