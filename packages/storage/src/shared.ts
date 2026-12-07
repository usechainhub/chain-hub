import os from "node:os";
import path from "node:path";
import { promises as fs } from "node:fs";

/**
 * Resolves the user's home directory for editor adapter targets. Reads
 * `process.env.HOME` directly rather than `os.homedir()` — under Bun,
 * `os.homedir()` does not re-derive from a `HOME` mutated at runtime, which
 * makes it impossible to redirect in tests. Reading the env var ourselves
 * keeps `chain-hub`'s behavior identical on real machines while staying testable.
 */
export function resolveHomeDir(): string {
  return process.env.HOME && process.env.HOME.trim().length > 0 ? process.env.HOME : os.homedir();
}

export async function ensureDir(dirPath: string): Promise<void> {
  await fs.mkdir(dirPath, { recursive: true });
}

/**
 * Writes via a temp file + rename so a crash never leaves a truncated file behind.
 * `mode` applies from the first byte, so secrets are never briefly world-readable.
 */
export async function writeFileAtomic(filePath: string, content: string, mode = 0o644): Promise<void> {
  const tempPath = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  try {
    await fs.writeFile(tempPath, content, { encoding: "utf8", mode });
    // Windows can transiently refuse rename-over-existing (AV scan, indexer or
    // another handle on the target) — retry briefly before giving up.
    for (let attempt = 0; ; attempt++) {
      try {
        await fs.rename(tempPath, filePath);
        break;
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (attempt >= 10 || (code !== "EPERM" && code !== "EBUSY" && code !== "EEXIST")) {
          throw error;
        }
        await new Promise((resolve) => setTimeout(resolve, 25 * (attempt + 1)));
      }
    }
  } finally {
    await fs.rm(tempPath, { force: true });
  }
}

/**
 * True when `target` is the hub folder itself or lives underneath it. Hub-internal
 * paths are managed state, not upstream sources — installs pointing at them get
 * `hub://` provenance so the copy is treated as hub-owned/editable.
 */
export function isPathInsideHub(chainHome: string, target: string): boolean {
  const home = path.resolve(chainHome);
  const resolved = path.resolve(target);
  return resolved === home || resolved.startsWith(home + path.sep);
}

const HUB_MARKER_DIRS = ["skills", "agents", "workflows", "rules", "prompts", "system", "memory", "logs"];

/**
 * True when `dir` looks like a chain home (system/meta.json or any standard
 * subdir). Guards destructive or initializing code paths — e.g. `uninstall` —
 * so a stray `--chain-home` can't wipe or seed an unrelated folder.
 */
export async function looksLikeHubDir(dir: string): Promise<boolean> {
  if (await pathExists(path.join(dir, "system", "meta.json"))) {
    return true;
  }
  for (const marker of HUB_MARKER_DIRS) {
    if (await pathExists(path.join(dir, marker))) {
      return true;
    }
  }
  return false;
}

export async function pathExists(target: string): Promise<boolean> {
  try {
    await fs.lstat(target);
    return true;
  } catch {
    return false;
  }
}

export function makeExcerpt(content: string, maxLength = 120): string {
  const stripped = content.replace(/^#{1,6}\s+.+$/m, "").replace(/\n+/g, " ").trim();
  return stripped.length > maxLength ? `${stripped.slice(0, maxLength)}…` : stripped;
}
