import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * Worktree-aware dev port resolution for the local API and dashboard.
 *
 * Mirrors the Silvfox port standard (scripts/dev-helper.ts): every service
 * port shifts by SILVFOX_PORT_OFFSET inside a worktree so checkouts run side
 * by side. CHAIN_HUB_PORT / CHAIN_HUB_WEB_PORT override outright. Node-only —
 * deliberately not re-exported from the package barrel so hub-web's browser
 * bundle never sees node:fs.
 */
export const DEFAULT_API_PORT = 2342;
export const DEFAULT_WEB_PORT = 4320;

type EnvLike = Record<string, string | undefined>;

/** Reads SILVFOX_PORT_OFFSET from the env, falling back to the repo-root `.env`. */
export function silvfoxPortOffset(
  env: EnvLike = process.env,
  cwd: string = process.cwd()
): number {
  const fromEnv = Number(env.SILVFOX_PORT_OFFSET ?? 0);
  if (fromEnv > 0) return fromEnv;
  // `bun dev` inside a package dir misses the repo-root .env; walk up until the
  // git root and read the var there, same as dev-helper.ts does.
  let dir = path.resolve(cwd);
  for (let depth = 0; depth < 8; depth += 1) {
    const envFile = path.join(dir, ".env");
    if (existsSync(envFile)) {
      const match = /^SILVFOX_PORT_OFFSET=(\d+)$/m.exec(readFileSync(envFile, "utf8"));
      if (match) return Number(match[1]);
    }
    if (existsSync(path.join(dir, ".git"))) return 0;
    dir = path.dirname(dir);
  }
  return 0;
}

/** API/dashboard port: CHAIN_HUB_PORT, else 2342 shifted by the worktree offset. */
export function resolveChainHubApiPort(
  env: EnvLike = process.env,
  cwd: string = process.cwd()
): number {
  const explicit = Number(env.CHAIN_HUB_PORT ?? 0);
  return explicit > 0 ? explicit : DEFAULT_API_PORT + silvfoxPortOffset(env, cwd);
}

/** Vite dev-server port: CHAIN_HUB_WEB_PORT, else 4320 shifted by the offset. */
export function resolveChainHubWebPort(
  env: EnvLike = process.env,
  cwd: string = process.cwd()
): number {
  const explicit = Number(env.CHAIN_HUB_WEB_PORT ?? 0);
  return explicit > 0 ? explicit : DEFAULT_WEB_PORT + silvfoxPortOffset(env, cwd);
}
