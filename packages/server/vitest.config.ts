import { defineConfig } from "vitest/config";

import { baseCoverage, TEST_TIMEOUT_MS } from "../../vitest.shared";

export default defineConfig({
  test: {
    testTimeout: TEST_TIMEOUT_MS,
    coverage: {
      ...baseCoverage,
      include: ["src/**/*.ts"],
      thresholds: {
        statements: 58,
        branches: 69,
        functions: 58,
        lines: 59
      }
    }
  }
});
