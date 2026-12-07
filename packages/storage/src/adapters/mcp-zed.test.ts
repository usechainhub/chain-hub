import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import type { AssetDetail } from "@chain-hub/contracts";

import {
  discoverZedContextServers,
  removeZedContextServer,
  stripJsonc,
  syncZedContextServers,
  writeZedContextServer
} from "./mcp-zed.js";

async function makeTmp(): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), "chain-hub-zed-mcp-test-"));
}

function mcpAsset(name: string): AssetDetail {
  return {
    id: `mcp:${name}`,
    kind: "mcp",
    name,
    relativePath: `mcp/${name}.md`,
    updatedAt: new Date().toISOString(),
    content: `---\nname: ${name}\nurl: "https://${name}.example.com/mcp"\nheaders: { Authorization: "Bearer tok" }\ntype: http\n---\n\nNotes.`
  };
}

describe("stripJsonc", () => {
  it("removes line comments, block comments and trailing commas, keeps strings intact", () => {
    const source = `// header\n{\n  "a": "x,//not a comment", /* block */ "b": "https://example.com/",\n  "c": [1, 2,],\n}\n`;
    expect(JSON.parse(stripJsonc(source))).toEqual({ a: "x,//not a comment", b: "https://example.com/", c: [1, 2] });
  });
});

describe("writeZedContextServer / removeZedContextServer", () => {
  it("writes a marked context_servers entry preserving JSONC comments and user settings", async () => {
    const file = path.join(await makeTmp(), "settings.json");
    await fs.writeFile(file, `// Zed settings\n//\n// docs: https://zed.dev\n{\n  "theme": "dark",\n  "context_servers": {\n    "mine": { "command": "mine", "args": [], },\n  },\n}\n`, "utf8");

    await writeZedContextServer(file, mcpAsset("demo"));

    const raw = await fs.readFile(file, "utf8");
    expect(raw.startsWith("// Zed settings\n//\n// docs: https://zed.dev\n")).toBe(true);

    const config = JSON.parse(stripJsonc(raw));
    expect(config.theme).toBe("dark");
    expect(config.context_servers.mine).toEqual({ command: "mine", args: [] });
    expect(config.context_servers.demo._chain_hub_source).toBe("mcp/demo");
    expect(config.context_servers.demo.url).toBe("https://demo.example.com/mcp");
    expect(config.context_servers.demo.type).toBeUndefined();

    await removeZedContextServer(file, "demo");
    const after = JSON.parse(stripJsonc(await fs.readFile(file, "utf8")));
    expect(after.context_servers.demo).toBeUndefined();
    expect(after.context_servers.mine).toEqual({ command: "mine", args: [] });
  });

  it("defaults args to [] for stdio servers (required by Zed's deserializer)", async () => {
    const file = path.join(await makeTmp(), "settings.json");
    const asset: AssetDetail = { ...mcpAsset("local"), content: `---\nname: local\ncommand: npx\nenv: { KEY: "v" }\n---\n\nx.` };

    await writeZedContextServer(file, asset);

    const config = JSON.parse(await fs.readFile(file, "utf8"));
    expect(config.context_servers.local).toEqual({ _chain_hub_source: "mcp/local", command: "npx", args: [], env: { KEY: "v" } });
  });

  it("refuses to overwrite a foreign server under the same name", async () => {
    const file = path.join(await makeTmp(), "settings.json");
    await fs.writeFile(file, JSON.stringify({ context_servers: { demo: { url: "https://user.example.com" } } }), "utf8");

    await writeZedContextServer(file, mcpAsset("demo"));

    const config = JSON.parse(await fs.readFile(file, "utf8"));
    expect(config.context_servers.demo).toEqual({ url: "https://user.example.com" });
  });
});

describe("syncZedContextServers", () => {
  it("rebuilds managed entries, drops stale ones and claims unmarked twins", async () => {
    const file = path.join(await makeTmp(), "settings.json");
    await fs.writeFile(
      file,
      JSON.stringify({
        theme: "dark",
        context_servers: {
          mine: { command: "mine", args: [] },
          stale: { _chain_hub_source: "mcp/stale", url: "https://old.example.com" },
          demo: { url: "https://user-twin.example.com" }
        }
      }),
      "utf8"
    );

    await syncZedContextServers(file, [mcpAsset("demo"), mcpAsset("other")]);

    const config = JSON.parse(await fs.readFile(file, "utf8"));
    expect(config.theme).toBe("dark");
    expect(config.context_servers.mine).toEqual({ command: "mine", args: [] });
    expect(config.context_servers.stale).toBeUndefined();
    expect(config.context_servers.demo._chain_hub_source).toBe("mcp/demo");
    expect(config.context_servers.demo.url).toBe("https://demo.example.com/mcp");
    expect(config.context_servers.other._chain_hub_source).toBe("mcp/other");
  });

  it("leaves a corrupt settings file untouched", async () => {
    const file = path.join(await makeTmp(), "settings.json");
    await fs.writeFile(file, "{ not json at all ", "utf8");

    await syncZedContextServers(file, [mcpAsset("demo")]);
    expect(await fs.readFile(file, "utf8")).toBe("{ not json at all ");
  });
});

describe("discoverZedContextServers", () => {
  it("returns foreign entries as mcp candidates, skipping managed ones", async () => {
    const file = path.join(await makeTmp(), "settings.json");
    await fs.writeFile(
      file,
      JSON.stringify({
        context_servers: {
          foreign: { url: "https://foreign.example.com", headers: { "x-key": "k" } },
          managed: { _chain_hub_source: "mcp/managed", url: "https://m.example.com" }
        }
      }),
      "utf8"
    );

    const candidates = await discoverZedContextServers(file);
    expect(candidates).toHaveLength(1);
    expect(candidates[0].kind).toBe("mcp");
    expect(candidates[0].name).toBe("foreign");
    expect(candidates[0].content).toContain("name: foreign");
    expect(candidates[0].content).toContain("https://foreign.example.com");
    expect(candidates[0].content).not.toContain("_chain_hub_source");
  });
});
