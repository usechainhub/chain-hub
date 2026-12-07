import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

import { type AssetKind, type EditorSyncFile, editorSyncFileSchema, type EditorSyncRecord } from "@chain-hub/contracts";

import { writeFileAtomic } from "./shared.js";

/**
 * Editor projections that are unfinished on this machine, in
 * `system/editor-sync.json` (never synced to other machines). Two sorts:
 * - `pending`: written before a hub change, cleared once every editor was
 *   handled — one left behind means the process died halfway.
 * - `failed`: one editor adapter threw.
 */

/** A younger pending record is most likely an operation that is still running. */
const PENDING_GRACE_MS = 30_000;

function storePath(chainHome: string): string {
  return path.join(chainHome, "system", "editor-sync.json");
}

function pendingKey(kind: AssetKind, name: string): string {
  return `pending:${kind}/${name}`;
}

function failedKey(editorId: string, kind: AssetKind, name: string): string {
  return `failed:${editorId}:${kind}/${name}`;
}

async function readFile(chainHome: string): Promise<EditorSyncFile> {
  try {
    return editorSyncFileSchema.parse(JSON.parse(await fs.readFile(storePath(chainHome), "utf8")));
  } catch {
    return { version: 1, records: {} };
  }
}

let queue: Promise<unknown> = Promise.resolve();

/** Serialized read-modify-write; skips the write when nothing changed. Never throws: bookkeeping must not break a sync. */
function mutate(chainHome: string, change: (records: EditorSyncFile["records"]) => void): Promise<void> {
  const run = queue.then(async () => {
    const file = await readFile(chainHome);
    const before = JSON.stringify(file.records);
    change(file.records);
    if (JSON.stringify(file.records) === before) {
      return;
    }
    await fs.mkdir(path.dirname(storePath(chainHome)), { recursive: true });
    await writeFileAtomic(storePath(chainHome), `${JSON.stringify(file, null, 2)}\n`);
  }).catch((error) => {
    console.warn("[chain-hub] could not record editor sync state:", error);
  });
  queue = run;
  return run;
}

/** Resolves to false when an earlier interrupted operation already left a marker, which is kept. */
export async function markEditorSyncPending(chainHome: string, kind: AssetKind, name: string): Promise<boolean> {
  let added = false;
  await mutate(chainHome, (records) => {
    added = !records[pendingKey(kind, name)];
    records[pendingKey(kind, name)] ??= { state: "pending", kind, name, at: new Date().toISOString() };
  });
  return added;
}

export function clearEditorSyncPending(chainHome: string, kind: AssetKind, name: string): Promise<void> {
  return mutate(chainHome, (records) => {
    delete records[pendingKey(kind, name)];
  });
}

function bulkKey(operationId: string): string {
  return `pending:bulk:${operationId}`;
}

/** Marks a change whose asset names are only known afterwards, such as an install. */
export async function markBulkSyncPending(chainHome: string): Promise<string> {
  const operationId = randomUUID();
  await mutate(chainHome, (records) => {
    records[bulkKey(operationId)] = { state: "pending", operationId, at: new Date().toISOString() };
  });
  return operationId;
}

export function clearBulkSyncPending(chainHome: string, operationId: string): Promise<void> {
  return mutate(chainHome, (records) => {
    delete records[bulkKey(operationId)];
  });
}

/** Replaces the setup failures with the outcome of the latest full editor setup. */
export function recordEditorSetupOutcome(chainHome: string, failures: EditorSyncFailure[]): Promise<void> {
  return mutate(chainHome, (records) => {
    for (const [key, record] of Object.entries(records)) {
      if (record.state === "failed" && !record.kind) {
        delete records[key];
      }
    }
    for (const failure of failures) {
      records[`failed:${failure.editorId}:setup`] = { state: "failed", ...failure, at: new Date().toISOString() };
    }
  });
}

export interface EditorSyncFailure {
  editorId: string;
  editorLabel: string;
  error: string;
}

/** Replaces the failures of one asset with the outcome of its latest sync. */
export function recordEditorSyncOutcome(
  chainHome: string,
  kind: AssetKind,
  name: string,
  failures: EditorSyncFailure[]
): Promise<void> {
  return mutate(chainHome, (records) => {
    for (const [key, record] of Object.entries(records)) {
      if (record.state === "failed" && record.kind === kind && record.name === name) {
        delete records[key];
      }
    }
    for (const failure of failures) {
      records[failedKey(failure.editorId, kind, name)] = {
        state: "failed",
        kind,
        name,
        ...failure,
        at: new Date().toISOString()
      };
    }
  });
}

/** Unfinished projections worth showing or retrying; skips operations that are probably still running. */
export async function listEditorSyncRecords(chainHome: string, now = Date.now()): Promise<EditorSyncRecord[]> {
  const { records } = await readFile(chainHome);
  return Object.values(records).filter(
    (record) => record.state === "failed" || now - Date.parse(record.at) >= PENDING_GRACE_MS
  );
}
