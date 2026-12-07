import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import type { AssetDetail } from "@chain-hub/contracts";

import {
  discoverCodexMcpServers,
  removeCodexMcpServer,
  syncCodexMcpServers,
  tomlValue,
  writeCodexMcpServer
} from "./mcp-toml.js";

async function makeTmp(): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), "chain-hub-codex-mcp-test-"));
}

function mcpAsset(name: string, remote = true): AssetDetail {
  const frontmatter = remote
    ? `url: "https://${name}.example.com/mcp"\nheaders: { Authorization: "Bearer tok" }\ntype: http`
    : `command: npx\nargs: ["-y", "${name}-server"]\nenv: { API_KEY: "k" }`;
  return {
    id: `mcp:${name}`,
    kind: "mcp",
    name,
    relativePath: `mcp/${name}.md`,
    updatedAt: new Date().toISOString(),
    content: `---\nname: ${name}\n${frontmatter}\n---\n\nNotes.`
  };
}

const FOREIGN_TOML = `model = "gpt-5"
[profiles.work]
model = "gpt-4"

[mcp_servers.mine]
command = "mine"
args = ["x"]

[notify]
beep = true
`;

describe("tomlValue", () => {
  it("serializes strings, arrays and inline tables with escaping", () => {
    expect(tomlValue('a"b\\c')).toBe('"a\\"b\\\\c"');
    expect(tomlValue(["-y", "pkg"])).toBe('["-y", "pkg"]');
    expect(tomlValue({ Authorization: "Bearer tok" })).toBe('{ Authorization = "Bearer tok" }');
    expect(tomlValue(true)).toBe("true");
    expect(tomlValue(30)).toBe("30");
  });
});

describe("writeCodexMcpServer / removeCodexMcpServer", () => {
  it("appends a marked mcp_servers table while preserving foreign config verbatim", async () => {
    const file = path.join(await makeTmp(), "config.toml");
    await fs.writeFile(file, FOREIGN_TOML, "utf8");

    await writeCodexMcpServer(file, mcpAsset("demo"));

    const raw = await fs.readFile(file, "utf8");
    expect(raw.startsWith(FOREIGN_TOML.trimEnd())).toBe(true);
    expect(raw).toContain('[mcp_servers.demo]');
    expect(raw).toContain('_chain_hub_source = "mcp/demo"');
    expect(raw).toContain('url = "https://demo.example.com/mcp"');
    expect(raw).toContain('http_headers = { Authorization = "Bearer tok" }');
    expect(raw).not.toContain("type =");

    await removeCodexMcpServer(file, "demo");
    const after = await fs.readFile(file, "utf8");
    expect(after).not.toContain("demo.example.com");
    expect(after).toContain('[mcp_servers.mine]');
    expect(after).toContain("[profiles.work]");
  });

  it("removes a stdio entry including its env", async () => {
    const file = path.join(await makeTmp(), "config.toml");
    await writeCodexMcpServer(file, mcpAsset("local", false));

    const raw = await fs.readFile(file, "utf8");
    expect(raw).toContain('command = "npx"');
    expect(raw).toContain('args = ["-y", "local-server"]');
    expect(raw).toContain('env = { API_KEY = "k" }');
  });

  it("refuses to overwrite a foreign server under the same name", async () => {
    const file = path.join(await makeTmp(), "config.toml");
    await fs.writeFile(file, FOREIGN_TOML, "utf8");

    await writeCodexMcpServer(file, mcpAsset("mine"));

    const raw = await fs.readFile(file, "utf8");
    expect(raw).not.toContain('mcp_servers."mine"');
    expect(raw).toContain("[mcp_servers.mine]");
  });
});

describe("syncCodexMcpServers", () => {
  it("rebuilds managed tables, drops stale ones (incl. subtables) and keeps foreign config", async () => {
    const file = path.join(await makeTmp(), "config.toml");
    await fs.writeFile(
      file,
      `${FOREIGN_TOML}
[mcp_servers.stale]
_chain_hub_source = "mcp/stale"
command = "old"

[mcp_servers.stale.env]
OLD = "1"
`,
      "utf8"
    );

    await syncCodexMcpServers(file, [mcpAsset("demo"), mcpAsset("local", false)]);

    const raw = await fs.readFile(file, "utf8");
    expect(raw).toContain('model = "gpt-5"');
    expect(raw).toContain("[profiles.work]");
    expect(raw).toContain("[mcp_servers.mine]");
    expect(raw).not.toContain("stale");
    expect(raw).toContain('[mcp_servers.demo]');
    expect(raw).toContain('[mcp_servers.local]');
  });
});

describe("discoverCodexMcpServers", () => {
  it("returns foreign server tables as mcp candidates, translating http_headers back to headers", async () => {
    const file = path.join(await makeTmp(), "config.toml");
    await fs.writeFile(
      file,
      `${FOREIGN_TOML}
[mcp_servers."remote one"]
url = "https://remote.example.com/mcp"
http_headers = { Authorization = "Bearer tok" }
enabled = true

[mcp_servers.ours]
_chain_hub_source = "mcp/ours"
url = "https://ours.example.com"
`,
      "utf8"
    );

    const candidates = await discoverCodexMcpServers(file);
    // "remote one" and the bare [mcp_servers.mine] in FOREIGN_TOML are foreign; "ours" is managed.
    expect(candidates.map((c) => c.name).sort()).toEqual(["mine", "remote one"]);
    const remote = candidates.find((c) => c.name === "remote one");
    expect(remote?.kind).toBe("mcp");
    expect(remote?.content).toContain("https://remote.example.com/mcp");
    expect(remote?.content).toContain("Authorization");
    expect(remote?.content).not.toContain("http_headers");
    expect(remote?.content).not.toContain("_chain_hub_source");
  });
});
