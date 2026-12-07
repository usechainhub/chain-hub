import {
  InvalidInputError,
  type Contribution,
  type ContributionDetail,
  type ContributionsRefreshResult
} from "@chain-hub/contracts";
import {
  ghAuthToken,
  getPullRequestState,
  listContributions,
  readContribution,
  resolveChainHome,
  writeContributionPrState
} from "@chain-hub/storage";

import { assertLearningsEnabled } from "./learnings-guard.js";

const PR_URL_RE = /github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)\/pull\/(\d+)/;

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Contribution docs under memory/learnings/contributions/, newest first. */
export async function listHubContributions(chainHome?: string): Promise<Contribution[]> {
  return listContributions(chainHome);
}

/** One contribution doc with its full content, for the read-only review surface. */
export async function getHubContribution(
  chainHome: string | undefined,
  date: string,
  skill: string
): Promise<ContributionDetail> {
  return readContribution(chainHome, date, skill);
}

/**
 * Re-check every contribution that has a recorded `**PR:**` url against the
 * GitHub API and write the resulting `**PR-state:**` back into the doc.
 * Uses the token `gh` already stores; per-PR failures are collected instead
 * of aborting the sweep so one dead repo cannot hide the rest.
 */
export async function refreshHubContributions(chainHome?: string): Promise<ContributionsRefreshResult> {
  const home = resolveChainHome(chainHome);
  await assertLearningsEnabled(home);

  const contributions = await listContributions(home);
  const withPr = contributions.filter((item) => item.prUrl);
  const errors: string[] = [];

  if (withPr.length > 0) {
    const token = await ghAuthToken();
    if (!token) {
      errors.push("gh is not authenticated — run `gh auth login` to refresh PR states");
    } else {
      for (const item of withPr) {
        const match = item.prUrl!.match(PR_URL_RE);
        if (!match) {
          errors.push(`${item.skill}: unrecognized PR url ${item.prUrl}`);
          continue;
        }
        try {
          const state = await getPullRequestState(token, match[1], Number(match[2]));
          if (!state) {
            errors.push(`${item.skill}: PR not found at ${item.prUrl}`);
            continue;
          }
          if (state !== item.state) {
            await writeContributionPrState(home, item.date, item.skill, item.prUrl!, state);
            item.state = state;
          }
        } catch (error) {
          errors.push(`${item.skill}: ${errorText(error)}`);
        }
      }
    }
  }

  return { contributions, errors, refreshedAt: new Date().toISOString() };
}

/** Write the PR result on a contribution doc (used by the contribute flow). */
export async function recordHubContributionPr(
  chainHome: string | undefined,
  date: string,
  skill: string,
  prUrl: string,
  state: "open" | "merged" | "closed" = "open"
): Promise<{ filePath: string }> {
  if (!PR_URL_RE.test(prUrl)) {
    throw new InvalidInputError(`Not a GitHub PR url: ${prUrl}`);
  }
  return writeContributionPrState(chainHome, date, skill, prUrl, state);
}
