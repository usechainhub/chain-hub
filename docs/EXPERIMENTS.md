# Experiments

## Experiment Cards

### EXP-001 — Learnings page single-queue rework
- Hypothesis: We believe the user reaches "find the issue and fix it" in
  one screen if the duplicated Needs-attention list merges into the
  reflection master–detail, because the job is control-focussed
  find-and-fix and the page currently buries its content below ~2400px
  of triage rows.
- Type: sprint
- Primary metric & threshold (pre-committed): H1-named content (the
  reflection detail + log form) visible within one viewport on a
  1440×900 screen with a full open-reports queue; zero heuristic
  severity-3 findings remaining on /learnings in re-audit.
- Guardrail metric: no triage capability lost — mark-addressed, audit,
  and fold flows still reachable in ≤2 clicks.
- Decision rule (pivot / persevere / iterate): persevere if both
  metrics pass; iterate if the merge loses triage speed.
- Result & verdict: shipped on wt/learnings-ux (2026-12-05). Self-check
  on a 1440×900 render: reflection detail + log form visible in one
  viewport with 57 open reports; duplicate queue gone; Dismiss now has a
  delayed-commit undo toast; slug input is a hub-skill combobox; submit
  disabled until valid. Awaiting user re-audit verdict.

## Experiment Backlog

| Idea | ICE (impact/confidence/ease) | Status |
|---|---|---|
| Undo toast for Mark addressed (sonner action) | high/high/med | shipped |
| Skill-slug combobox fed from hub skills | high/high/low | shipped |
| De-jargon verbs: fold → "Apply learnings", mark addressed → "Dismiss", plus H1 = "Learnings" | med/high/low | shipped |
| Fixed row template for triage list (actions slot constant) | med/high/low | shipped |
| Event-type badges: failure=destructive, correction=warning | low/high/low | shipped |
| Return path from Library audit → Learnings | low/med/low | shipped |
| Progressive full fold preview (stream per-skill outcomes into the dialog for the bulk path) | med/med/med | shipped |
| Per-skill Review & apply from the detail card (one audit, dialog in seconds; Apply-all respects preview scope) | high/med/med | shipped |
| Disable Log event submit until valid + inline hint | med/high/low | shipped |
| Health: compact/grouped security-scan issue list (45+ cards wall) | high/med/med | shipped |
| Overview: banner names issue kinds (49 skill/security issues) vs generic count | med/high/low | shipped |
| Overview: H1 "Hub status" → "Overview" (match nav) | low/high/low | shipped |
| Health: "~/agents drift" metric label in plain language | med/med/low | shipped |
| Library: consistent kind filters (pills show all 7 incl. empty, or trim sidebar) | med/med/low | shipped |
| Library: drop duplicated "Upstream-owned" line on upstream cards | low/high/low | shipped |
| Shared date formatter (unambiguous) across Overview + Library | low/med/med | shipped |
| Library: "Mcp" → "MCP" pill casing | low/high/low | shipped |
