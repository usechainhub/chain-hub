import { defineConfig } from "vitest/config";

import { baseCoverage, TEST_TIMEOUT_MS } from "../../vitest.shared";

export default defineConfig({
  test: {
    testTimeout: TEST_TIMEOUT_MS,
    coverage: {
      ...baseCoverage,
      include: ["src/**/*.ts"],
      thresholds: {
        statements: 65,
        branches: 52,
        functions: 59,
        lines: 67
      }
    }
  }
});
