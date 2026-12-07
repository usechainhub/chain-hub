import { useRef, useState } from 'react';

import { errorMessage, learningsApi } from '@/lib/api';
import type { FoldSkillResult } from '@/types';

/** Skills previewed in parallel; each is a server-side audit, so keep this low. */
const CONCURRENCY = 2;

function failedResult(skill: string, error: string): FoldSkillResult {
  return {
    skill,
    outcome: 'failed',
    findingCount: 0,
    findings: [],
    currentContent: null,
    proposedContent: null,
    learningsConsidered: 0,
    artifactPath: null,
    error
  };
}

/**
 * Progressive bulk preview: instead of one blocking fold dry-run for every
 * open skill (which can spin for a minute), each skill gets its own dry-run
 * so outcomes stream into the dialog as they land and early results can be
 * applied while later audits are still running. Closing the dialog cancels
 * the remaining queue via a run id.
 */
export function useProgressiveFoldPreview() {
  const [skills, setSkills] = useState<string[]>([]);
  const [pendingSkills, setPendingSkills] = useState<string[]>([]);
  const [results, setResults] = useState<FoldSkillResult[]>([]);
  const [running, setRunning] = useState(false);
  const runId = useRef(0);

  const cancel = () => {
    runId.current += 1;
    setRunning(false);
    setPendingSkills([]);
  };

  const start = (skillNames: string[]) => {
    const id = ++runId.current;
    setSkills(skillNames);
    setPendingSkills([...skillNames]);
    setResults([]);
    setRunning(true);

    const queue = [...skillNames];
    const next = async (): Promise<void> => {
      const skill = queue.shift();
      if (skill === undefined || runId.current !== id) {
        return;
      }
      try {
        const res = await learningsApi.fold({ skill, dryRun: true });
        if (runId.current !== id) return;
        setResults((prev) => [...prev, res.results[0] ?? failedResult(skill, 'No result returned')]);
      } catch (error) {
        if (runId.current !== id) return;
        setResults((prev) => [...prev, failedResult(skill, errorMessage(error, 'Preview failed'))]);
      }
      setPendingSkills((prev) => prev.filter((name) => name !== skill));
      await next();
    };

    const workers = Array.from({ length: Math.min(CONCURRENCY, queue.length) }, () => next());
    void Promise.all(workers).then(() => {
      if (runId.current === id) {
        setRunning(false);
      }
    });
  };

  return { start, cancel, skills, pendingSkills, results, running };
}
