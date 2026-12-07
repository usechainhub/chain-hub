import { existsSync } from "node:fs";
import path from "node:path";

import { resolveChainHubApiPort } from "@chain-hub/contracts/dev-ports";

import { isAddressInUseError, reclaimPort } from "./dev-port.js";
import { startServer } from "./index.js";

const PORT = resolveChainHubApiPort();
const MAX_BIND_ATTEMPTS = 3;

function resolveDevStaticRoot(): string | undefined {
  const candidate = path.resolve(process.cwd(), "web/dist");
  if (existsSync(path.join(candidate, "index.html"))) {
    return candidate;
  }
  const alt = path.resolve(process.cwd(), "../../web/dist");
  if (existsSync(path.join(alt, "index.html"))) {
    return alt;
  }
  return undefined;
}

async function startDevServer(): Promise<void> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_BIND_ATTEMPTS; attempt += 1) {
    try {
      // The Vite dev server proxies /api from a loopback origin whose port may float.
      await startServer({
        port: PORT,
        staticRoot: resolveDevStaticRoot(),
        requestGuard: { allowLoopbackOrigins: true }
      });
      console.log(`Chain Hub dev server running at http://127.0.0.1:${PORT}`);
      return;
    } catch (error) {
      lastError = error;
      if (!isAddressInUseError(error) || attempt === MAX_BIND_ATTEMPTS) {
        break;
      }

      console.warn(
        `Port ${PORT} busy (attempt ${attempt}/${MAX_BIND_ATTEMPTS}); reclaiming and retrying…`
      );
      await reclaimPort(PORT);
    }
  }

  const message = lastError instanceof Error ? lastError.message : String(lastError);
  console.error(`Failed to start Chain Hub server: ${message}`);
  process.exit(1);
}

await startDevServer();
