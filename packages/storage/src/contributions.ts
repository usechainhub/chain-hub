import { promises as fs } from "node:fs";
import path from "node:path";

import {
  InvalidInputError,
  NotFoundError,
  type Contribution,
  type ContributionState
} from "@chain-hub/contracts";

import { resolveChainHome } from "./asset-paths.js";
import { ensureDir, pathExists } from "./shared.js";

const CONTRIBUTION_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CONTRIBUTION_SLUG_RE = /^[a-z0-9-]+$/;
const REPO_RE = /github\.com[/:]([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?\/?$/;
const FIELD_RE = (name: string) => new RegExp(`^\\*\\*${name}:\\*\\*\\s+(.+)$`, "m");

export function contributionsDir(chainHome: string): string {
  return path.join(chainHome, "memory", "learnings", "contributions");
}

function stripTicks(value: string): string {
  return value.trim().replace(/^`+|`+$/g, "");
}

function readField(content: string, name: string): string | null {
  const raw = content.match(FIELD_RE(name))?.[1];
  return raw ? stripTicks(raw) : null;
}

function normalizeRepo(raw: string | null): string | null {
  if (!raw) return null;
  const match = raw.match(REPO_RE) ?? raw.match(/^([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)$/);
  return match ? match[1] : null;
}

function parseContributionFile(date: string, fileName: string, content: string): Contribution {
  const skill = fileName.slice(0, -3);
  const repo = normalizeRepo(readField(content, "Repo"));
  const file = readField(content, "File");
  const prUrl = readField(content, "PR");
  const compareUrl = readField(content, "Compare");
  const issueUrl = readField(content, "Issue");
  const rawState = readField(content, "PR-state")?.toLowerCase();
  const state: ContributionState =
    rawState === "merged" || rawState === "closed"
      ? rawState
      : prUrl
        ? "open"
        : issueUrl
          ? "awaiting"
          : "prepared";
  return { date, skill, repo, file, prUrl, compareUrl, issueUrl, state, fileName };
}

/** Contribution docs on disk, newest date first, for the review surface. */
export async function listContributions(chainHomeInput: string | undefined): Promise<Contribution[]> {
  const chainHome = resolveChainHome(chainHomeInput);
  const root = contributionsDir(chainHome);
  if (!(await pathExists(root))) {
    return [];
  }

  const out: Contribution[] = [];
  for (const date of (await fs.readdir(root)).filter((name) => CONTRIBUTION_DATE_RE.test(name))) {
    const dir = path.join(root, date);
    for (const fileName of (await fs.readdir(dir)).filter(
      (name) => name.endsWith(".md") && name !== "INDEX.md"
    )) {
      if (!CONTRIBUTION_SLUG_RE.test(fileName.slice(0, -3))) continue;
      const raw = await fs.readFile(path.join(dir, fileName), "utf8");
      out.push(parseContributionFile(date, fileName, raw));
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || a.skill.localeCompare(b.skill));
}

export async function readContribution(
  chainHomeInput: string | undefined,
  date: string,
  skill: string
): Promise<Contribution & { content: string }> {
  const chainHome = resolveChainHome(chainHomeInput);
  if (!CONTRIBUTION_DATE_RE.test(date) || !CONTRIBUTION_SLUG_RE.test(skill)) {
    throw new InvalidInputError(`Invalid contribution reference: ${date}/${skill}`);
  }
  const fileName = `${skill}.md`;
  const filePath = path.join(contributionsDir(chainHome), date, fileName);
  if (!(await pathExists(filePath))) {
    throw new NotFoundError(`Contribution not found: ${date}/${skill}`);
  }
  const content = await fs.readFile(filePath, "utf8");
  return { ...parseContributionFile(date, fileName, content), content };
}

/**
 * Record or update the PR result on a contribution doc. The contribute flow
 * appends `**PR:** <url>` after the `**File:**` header and keeps
 * `**PR-state:**` under it; refreshes rewrite the state line in place.
 */
export async function writeContributionPrState(
  chainHomeInput: string | undefined,
  date: string,
  skill: string,
  prUrl: string,
  state: ContributionState
): Promise<{ filePath: string }> {
  const chainHome = resolveChainHome(chainHomeInput);
  if (!CONTRIBUTION_DATE_RE.test(date) || !CONTRIBUTION_SLUG_RE.test(skill)) {
    throw new InvalidInputError(`Invalid contribution reference: ${date}/${skill}`);
  }
  const dir = path.join(contributionsDir(chainHome), date);
  await ensureDir(dir);
  const filePath = path.join(dir, `${skill}.md`);
  if (!(await pathExists(filePath))) {
    throw new NotFoundError(`Contribution not found: ${date}/${skill}`);
  }

  const lines = (await fs.readFile(filePath, "utf8")).split("\n");
  const prLine = `**PR:** ${prUrl}`;
  const stateLine = `**PR-state:** ${state}`;
  const prIdx = lines.findIndex((line) => line.startsWith("**PR:**"));
  const stateIdx = lines.findIndex((line) => line.startsWith("**PR-state:**"));

  if (prIdx >= 0) lines[prIdx] = prLine;
  if (stateIdx >= 0) lines[stateIdx] = stateLine;

  if (prIdx < 0) {
    const fileIdx = lines.findIndex((line) => line.startsWith("**File:**"));
    const insertAt = fileIdx >= 0 ? fileIdx + 1 : lines.length;
    lines.splice(insertAt, 0, ...(stateIdx >= 0 ? [prLine] : [prLine, stateLine]));
  } else if (stateIdx < 0) {
    lines.splice(prIdx + 1, 0, stateLine);
  }

  await fs.writeFile(filePath, lines.join("\n"), "utf8");
  return { filePath };
}
