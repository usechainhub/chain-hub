import type { CaptureEvent, SkillReflection } from '@/types';

/** Deep-link into Library, optionally straight into the audit flow. */
export function librarySkillLink(skill: string, options?: { audit?: boolean }): string {
  const params = new URLSearchParams({ kind: 'skills', asset: skill });
  if (options?.audit) {
    params.set('audit', '1');
    params.set('from', 'learnings');
  }
  return `/library?${params.toString()}`;
}

/** Open field reports on a reflection entry. */
export function openReportCount(skill: SkillReflection): number {
  return skill.openCorrectionCount + skill.openFailureCount + skill.openNoteCount;
}

/** Split reflections into actionable collections (most open reports first) and quiet ones. */
export function groupReflections(skills: SkillReflection[]): { open: SkillReflection[]; quiet: SkillReflection[] } {
  const open = skills
    .filter((skill) => openReportCount(skill) > 0)
    .sort((a, b) => openReportCount(b) - openReportCount(a) || b.lastSeen.localeCompare(a.lastSeen));
  return { open, quiet: skills.filter((skill) => openReportCount(skill) === 0) };
}

/** Field-report types that carry something a skill should learn; mirrors the backend fold filter. */
export const OPEN_REPORT_TYPES: ReadonlySet<CaptureEvent['type']> = new Set(['correction', 'failure', 'note']);

/** A skill's unaddressed field reports out of the learnings timeline, newest first. */
export function selectOpenReports(events: CaptureEvent[], skill: SkillReflection): CaptureEvent[] {
  return events.filter(
    (event) =>
      event.skill === skill.skill &&
      OPEN_REPORT_TYPES.has(event.type) &&
      (!skill.resolvedAt || event.capturedAt > skill.resolvedAt)
  );
}

/**
 * Deep-link into Library's create flow for a topic without a skill yet, prefilled with
 * the slug and its open reports as draft intent. Keeping the slug as the name lets the
 * next fold attach the same reports to the new skill.
 */
export function libraryCreateFromReportsLink(skill: string, reports: CaptureEvent[]): string {
  const params = new URLSearchParams({ create: '1', kind: 'skills', name: skill });
  if (reports.length > 0) {
    const lines = reports.map((report) => `- [${report.type}] ${report.summary}`).join('\n');
    params.set('intent', `New skill "${skill}" distilled from these captured field reports:\n${lines}`);
  }
  return `/library?${params.toString()}`;
}
