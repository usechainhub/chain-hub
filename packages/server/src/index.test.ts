import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createServer } from "./index.js";

async function makeTmpHub(): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), "chain-hub-server-test-"));
}

// Asset CRUD syncs to editor adapters, which write under os.homedir(). Point HOME
// at a throwaway dir for every test in this file so we never touch the real
// developer machine's ~/.claude, ~/.cursor, etc.
const originalHome = process.env.HOME;
let tmpHome: string;

beforeEach(async () => {
  tmpHome = await fs.mkdtemp(path.join(os.tmpdir(), "chain-hub-server-home-"));
  // Chain Hub only syncs into editors it finds; pretend Claude Code is installed.
  await fs.mkdir(path.join(tmpHome, ".claude"), { recursive: true });
  process.env.HOME = tmpHome;
});

afterEach(() => {
  process.env.HOME = originalHome;
});

async function getJson<T>(app: ReturnType<typeof createServer>, url: string): Promise<T> {
  const res = await app.request(url);
  return res.json() as Promise<T>;
}

async function postJson<T>(
  app: ReturnType<typeof createServer>,
  url: string,
  body: unknown
): Promise<{ status: number; data: T }> {
  const res = await app.request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  return { status: res.status, data: (await res.json()) as T };
}

async function putJson<T>(
  app: ReturnType<typeof createServer>,
  url: string,
  body: unknown
): Promise<{ status: number; data: T }> {
  const res = await app.request(url, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  return { status: res.status, data: (await res.json()) as T };
}

/** New hubs start with learnings disabled; tests exercising it opt in first. */
async function enableLearnings(app: ReturnType<typeof createServer>): Promise<void> {
  const { status } = await putJson(app, "/api/settings/hub", { learningsEnabled: true });
  expect(status).toBe(200);
}

describe("GET /api/overview", () => {
  it("returns a valid overview", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });
    const data = await getJson<{ chainHome: string; health: { ok: boolean } }>(app, "/api/overview");
    expect(data.chainHome).toBe(hub);
    expect(typeof data.health).toBe("object");
  });
});

describe("GET /api/validate", () => {
  it("passes on a fresh hub", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });
    const data = await getJson<{ ok: boolean; issues: string[] }>(app, "/api/validate");
    expect(data.ok).toBe(true);
    expect(data.issues).toHaveLength(0);
  });
});

describe("Library CRUD", () => {
  it("POST /api/library creates an asset", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });
    const { status, data } = await postJson<{ name: string; kind: string }>(app, "/api/library", {
      kind: "skills",
      name: "integration-skill",
      content: "# Integration Skill"
    });
    expect(status).toBe(201);
    expect(data.name).toBe("integration-skill");
    expect(data.kind).toBe("skills");

    const skillPath = path.join(tmpHome, ".claude", "skills", "integration-skill", "SKILL.md");
    await expect(fs.stat(skillPath)).resolves.toBeDefined();
  });

  it("GET /api/library lists assets", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });
    await postJson(app, "/api/library", { kind: "skills", name: "list-test", content: "# Test" });
    const list = await getJson<{ name: string }[]>(app, "/api/library");
    expect(list.some((a) => a.name === "list-test")).toBe(true);
  });

  it("GET /api/library/:kind/:name returns asset detail", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });
    await postJson(app, "/api/library", { kind: "workflows", name: "my-flow", content: "# Flow" });
    const detail = await getJson<{ name: string; content: string }>(app, "/api/library/workflows/my-flow");
    expect(detail.name).toBe("my-flow");
    expect(detail.content).toContain("Flow");
  });

  it("DELETE /api/library/:kind/:name removes asset", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });
    await postJson(app, "/api/library", { kind: "rules", name: "del-rule", content: "# Rule" });

    const res = await app.request("/api/library/rules/del-rule", { method: "DELETE" });
    expect(res.status).toBe(200);

    const list = await getJson<{ name: string }[]>(app, "/api/library?kind=rules");
    expect(list.some((a) => a.name === "del-rule")).toBe(false);
  });

  it("POST /api/library returns 400 for invalid payload", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });
    const res = await app.request("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "invalid-kind" })
    });
    expect(res.status).toBe(400);
  });

  it("GET /api/library/:kind/:name returns 404 for missing asset", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });
    const res = await app.request("/api/library/skills/non-existent-skill");
    expect(res.status).toBe(404);
  });

  it("DELETE /api/library/:kind/:name returns 400 for path traversal", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });
    const res = await app.request("/api/library/skills/..%2F..%2Fescaped", { method: "DELETE" });
    expect(res.status).toBe(400);
  });
});

describe("Cross-origin access", () => {
  // hub-web reaches the API same-origin (served by this server, or via the Vite /api proxy in dev),
  // so no origin — not even another localhost port — gets CORS read access.
  it("sends no CORS headers to other origins, including other localhost ports", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });

    for (const origin of ["http://localhost:5173", "http://127.0.0.1:3000", "https://evil-site.com"]) {
      const res = await app.request("/api/overview", { headers: { Origin: origin } });
      expect(res.headers.get("access-control-allow-origin")).toBeNull();
    }
  });
});

describe("Asset kind validation", () => {
  it("returns 400 for an unknown asset kind instead of resolving a path", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });

    const res = await app.request("/api/library/secrets/anything", { method: "DELETE" });

    expect(res.status).toBe(400);
  });
});

describe("Learnings", () => {
  it("GET /api/settings/hub reports the module disabled on a fresh hub", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });
    const settings = await getJson<{ learningsEnabled: boolean }>(app, "/api/settings/hub");
    expect(settings.learningsEnabled).toBe(false);
  });

  it("POST /api/learnings/capture is rejected while learnings is disabled", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });
    const { status, data } = await postJson<{ error: string }>(app, "/api/learnings/capture", {
      type: "note",
      skill: "alpha",
      summary: "blocked"
    });
    expect(status).toBe(409);
    expect(data.error).toMatch(/disabled/i);
  });

  it("POST /api/learnings/capture appends event", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });
    await enableLearnings(app);
    const { status, data } = await postJson<{ id: string; type: string; skill: string }>(
      app,
      "/api/learnings/capture",
      { type: "success", skill: "server-skill", summary: "Integration test passed" }
    );
    expect(status).toBe(201);
    expect(data.type).toBe("success");
    expect(data.skill).toBe("server-skill");
    expect(data.id).toBeTruthy();
  });

  it("GET /api/learnings returns timeline with new event", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });
    await enableLearnings(app);
    await postJson(app, "/api/learnings/capture", { type: "note", skill: "alpha", summary: "a note" });
    await postJson(app, "/api/learnings/capture", { type: "correction", skill: "beta", summary: "a fix" });

    const timeline = await getJson<{
      totalEvents: number;
      returnedEvents: number;
      skippedLines: number;
      status: string;
    }>(app, "/api/learnings");
    expect(timeline.totalEvents).toBe(2);
    expect(timeline.returnedEvents).toBe(2);
    expect(timeline.skippedLines).toBe(0);
    expect(timeline.status).toBe("active");
  });

  it("GET /api/learnings?limit=1&offset=0 paginates", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });
    await enableLearnings(app);
    for (let i = 0; i < 3; i++) {
      await postJson(app, "/api/learnings/capture", { type: "note", skill: `s${i}`, summary: `event ${i}` });
    }
    const page = await getJson<{ returnedEvents: number; offset: number }>(
      app,
      "/api/learnings?limit=1&offset=0"
    );
    expect(page.returnedEvents).toBe(1);
    expect(page.offset).toBe(0);
  });

  it("GET /api/learnings/reflect returns per-skill report", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });
    await enableLearnings(app);
    await postJson(app, "/api/learnings/capture", { type: "success", skill: "reflect-skill", summary: "win" });
    await postJson(app, "/api/learnings/capture", { type: "success", skill: "reflect-skill", summary: "win again" });

    const report = await getJson<{ totalSkills: number; skills: { skill: string; trend: string }[] }>(
      app,
      "/api/learnings/reflect"
    );
    expect(report.totalSkills).toBe(1);
    expect(report.skills[0].skill).toBe("reflect-skill");
    expect(report.skills[0].trend).toBe("improving");
  });

  it("POST /api/learnings/fold marks skill-less slugs as orphans without AI", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });
    await enableLearnings(app);
    await postJson(app, "/api/learnings/capture", { type: "failure", skill: "ghost", summary: "no such skill" });

    const { status, data } = await postJson<{ results: { skill: string; outcome: string }[] }>(
      app,
      "/api/learnings/fold",
      {}
    );
    expect(status).toBe(200);
    expect(data.results).toHaveLength(1);
    expect(data.results[0].skill).toBe("ghost");
    expect(data.results[0].outcome).toBe("orphan");
  });
});

describe("GET /api/setup", () => {
  it("returns a setup guide with steps", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });
    const guide = await getJson<{ steps: { id: string }[] }>(app, "/api/setup");
    expect(Array.isArray(guide.steps)).toBe(true);
    expect(guide.steps.length).toBeGreaterThan(0);
  });
});

describe("AI settings and draft-prompt", () => {
  it("GET /api/settings/ai returns defaults without secrets", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });
    const settings = await getJson<{
      provider: string;
      anthropicApiKeyConfigured: boolean;
      openaiApiKeyConfigured: boolean;
    }>(app, "/api/settings/ai");
    expect(settings.provider).toBe("ollama");
    expect(settings.anthropicApiKeyConfigured).toBe(false);
    expect(settings.openaiApiKeyConfigured).toBe(false);
  });

  it("PUT /api/settings/ai stores provider and key without leaking it", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });
    const res = await app.request("/api/settings/ai", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: "openai",
        openaiApiKey: "sk-secret-for-test"
      })
    });
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      provider: string;
      openaiApiKeyConfigured: boolean;
    };
    expect(data.provider).toBe("openai");
    expect(data.openaiApiKeyConfigured).toBe(true);
    expect(JSON.stringify(data)).not.toContain("sk-secret-for-test");
  });

  it("POST /api/ai/draft-prompt rejects empty intent", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });
    const res = await app.request("/api/ai/draft-prompt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ intent: "" })
    });
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  it("POST /api/ai/draft-prompt returns 400 when Anthropic key is missing", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });
    await app.request("/api/settings/ai", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "anthropic" })
    });

    const res = await app.request("/api/ai/draft-prompt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ intent: "Write a helpful prompt" })
    });
    expect(res.status).toBe(400);
    const data = (await res.json()) as { error: string };
    expect(data.error).toMatch(/Anthropic API key/i);
  });

  it("POST /api/ai/classify-asset returns 400 when Anthropic key is missing", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });
    await postJson(app, "/api/library", {
      kind: "prompts",
      name: "demo-prompt",
      content: "Review this PR carefully."
    });
    await app.request("/api/settings/ai", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "anthropic" })
    });

    const res = await app.request("/api/ai/classify-asset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "prompts", name: "demo-prompt" })
    });
    expect(res.status).toBe(400);
    const data = (await res.json()) as { error: string };
    expect(data.error).toMatch(/Anthropic API key/i);
  });

  it("POST /api/ai/audit-asset returns 400 when Anthropic key is missing", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });
    await postJson(app, "/api/library", {
      kind: "skills",
      name: "demo-skill",
      content: "# Demo\n\nBody."
    });
    await app.request("/api/settings/ai", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "anthropic" })
    });

    const res = await app.request("/api/ai/audit-asset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "skills", name: "demo-skill" })
    });
    expect(res.status).toBe(400);
    const data = (await res.json()) as { error: string };
    expect(data.error).toMatch(/Anthropic API key/i);
  });

  it("POST /api/ai/audit-asset returns 504 when the provider times out", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });
    await postJson(app, "/api/library", { kind: "skills", name: "demo-skill", content: "# Demo\n\nBody." });
    await app.request("/api/settings/ai", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "anthropic", anthropicApiKey: "sk-ant-test" })
    });

    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => {
      throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    }) as unknown as typeof fetch;
    try {
      const res = await app.request("/api/ai/audit-asset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "skills", name: "demo-skill" })
      });
      expect(res.status).toBe(504);
      const data = (await res.json()) as { error: string };
      expect(data.error).toMatch(/timed out/i);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("POST /api/ai/improve-asset returns 400 when Anthropic key is missing", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });
    await postJson(app, "/api/library", {
      kind: "skills",
      name: "demo-skill",
      content: "# Demo\n\nBody."
    });
    await app.request("/api/settings/ai", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "anthropic" })
    });

    const res = await app.request("/api/ai/improve-asset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "skills",
        name: "demo-skill",
        findings: [{ severity: "medium", title: "Tighten steps", detail: "Make steps concrete." }]
      })
    });
    expect(res.status).toBe(400);
    const data = (await res.json()) as { error: string };
    expect(data.error).toMatch(/Anthropic API key/i);
  });
});

describe("Error responses", () => {
  async function send(app: ReturnType<typeof createServer>, url: string, init?: RequestInit) {
    const res = await app.request(url, init);
    return { status: res.status, body: (await res.json()) as { error?: string } };
  }

  it("maps schema errors to 400 JSON instead of a plain-text 500", async () => {
    const app = createServer({ chainHome: await makeTmpHub() });
    const result = await send(app, "/api/library/skills/install", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}"
    });
    expect(result.status).toBe(400);
    expect(result.body.error).toMatch(/exactly one of path or repo/);
  });

  it("maps malformed JSON to 400", async () => {
    const app = createServer({ chainHome: await makeTmpHub() });
    const result = await send(app, "/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{not json"
    });
    expect(result.status).toBe(400);
    expect(result.body.error).toMatch(/valid JSON/);
  });

  it("rejects unknown kinds and invalid paging in query strings", async () => {
    const app = createServer({ chainHome: await makeTmpHub() });
    expect((await send(app, "/api/library?kind=bogus")).status).toBe(400);
    expect((await send(app, "/api/learnings?limit=abc")).status).toBe(400);
    expect((await send(app, "/api/learnings?limit=5")).status).toBe(200);
  });

  it("maps name clashes to 409 and missing skill files to 404", async () => {
    const hub = await makeTmpHub();
    const app = createServer({ chainHome: hub });
    const create = {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "rules", name: "twice", content: "# Twice" })
    };
    expect((await send(app, "/api/library", create)).status).toBe(201);
    const clash = await send(app, "/api/library", create);
    expect(clash.status).toBe(409);
    expect(clash.body.error).toMatch(/already exists/);

    expect((await send(app, "/api/library/skills/welcome/files/missing.md")).status).toBe(404);
  });
});

describe("Request limits and unknown routes", () => {
  it("rejects bodies over the limit with a readable 413", async () => {
    const app = createServer({ chainHome: await makeTmpHub() });
    const body = JSON.stringify({ files: [{ path: "SKILL.md", contentBase64: "a".repeat(26 * 1024 * 1024) }] });
    const res = await app.request("/api/library/skills/install-bundle", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Content-Length": String(body.length) },
      body
    });
    expect(res.status).toBe(413);
    expect(((await res.json()) as { error: string }).error).toMatch(/max 25 MB/);
  });

  it("answers unknown API routes with JSON 404, even when the dashboard is served", async () => {
    const staticRoot = await fs.mkdtemp(path.join(os.tmpdir(), "chain-hub-static-"));
    await fs.writeFile(path.join(staticRoot, "index.html"), "<!doctype html><div id=\"root\"></div>", "utf8");
    const app = createServer({ chainHome: await makeTmpHub(), staticRoot });

    const get = await app.request("/api/does-not-exist");
    expect(get.status).toBe(404);
    expect(await get.json()).toEqual({ error: "Unknown API route" });

    const post = await app.request("/api/does-not-exist", { method: "POST" });
    expect(post.status).toBe(404);
    expect(await post.json()).toEqual({ error: "Unknown API route" });

    const page = await app.request("/library");
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('id="root"');
  });

  it("rejects overly long learning summaries", async () => {
    const app = createServer({ chainHome: await makeTmpHub() });
    const res = await app.request("/api/learnings/capture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "note", skill: "pdf", summary: "x".repeat(1001) })
    });
    expect(res.status).toBe(400);
  });
});
