export const baseCoverage = {
  provider: "v8" as const,
  reporter: ["text", "html", "json-summary"] as const
};

/** Many tests spawn git; the 5s default times out on a loaded machine. Same limit as the root test script. */
export const TEST_TIMEOUT_MS = 15_000;
