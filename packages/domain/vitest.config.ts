import { defineConfig } from "vitest/config";

import { baseCoverage, TEST_TIMEOUT_MS } from "../../vitest.shared";

export default defineConfig({
  test: {
    testTimeout: TEST_TIMEOUT_MS,
    coverage: {
      ...baseCoverage,
      include: ["src/**/*.ts"],
      thresholds: {
        statements: 74,
        branches: 58,
        functions: 75,
        lines: 75
      }
    }
  }
});
