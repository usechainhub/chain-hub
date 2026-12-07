# Improve App Plan

## Context

Journey started 2026-12-05 on `apps/chain-hub/app` — the hub-web dashboard
(:4320 dev / :2342 prod) for the local-first Chain Hub control plane.

Intake answers:

- **Rough spots (user):** confusing flows, dead interactions, visual polish —
  not slowness.
- **Focus flow (user):** Learnings (capture/reflect timeline). Audits center
  there first, then spread to Overview/Health, Library + Discover, Integrations.
- **Evidence:** own daily usage only; the user is the user (PRODUCT.md
  "Evidence on Hand"). No recordings, tickets or analytics.
- **Job statement:** the PRODUCT.md framing was confirmed "grotendeels" —
  Phase 1 sharpens where the emphasis differs.
- **Platform:** web only, desktop-first (Electron-capable Hono server +
  React dashboard).
- **Upsell surfaces:** none — local-first, free, no paywall.
- **Existing docs:** `web/PRODUCT.md`, `web/DESIGN.md` (impeccable
  artifacts), repo `AGENTS.md` learned preferences (Signaal direction,
  premium/simple/sleek, Layout Direction A).

Artifact mapping for this repo: journey docs live in `app/docs/`;
`DESIGN.md` → `web/DESIGN.md` and `PRODUCT.md` → `web/PRODUCT.md` (existing
files, extended — never restarted).

## Phase Status

| Phase | Skill | Status | Artifact | Date |
|---|---|---|---|---|
| 1 | jobs-to-be-done | done | CUSTOMER.md | 2026-12-05 |
| 2 | ux-heuristics | done | web/DESIGN.md, EXPERIMENTS.md | 2026-12-05 |
| 3 | design-everyday-things | done | web/DESIGN.md, EXPERIMENTS.md | 2026-12-05 |
| 4 | refactoring-ui | done | web/DESIGN.md, EXPERIMENTS.md | |
| 5 | microinteractions | done | web/DESIGN.md, EXPERIMENTS.md | |
| 6 | made-to-stick | done (Learnings copy pass; POSITIONING.md n/a for a local tool) | EXPERIMENTS.md | 2026-12-05 |
| 7 | influence-psychology | skipped: no in-app upsell/paywall surfaces (local-first, free) | POSITIONING.md, EXPERIMENTS.md | |
| 8 | high-perf-browser | deferred: no perf pain reported; revisit if audits flag it | web/DESIGN.md, EXPERIMENTS.md | |
| 9 | steve-jobs-design-review | done: NOT DONE (7/10) on Learnings; primary-action latency flagged | web/DESIGN.md, EXPERIMENTS.md | 2026-12-05 |

Statuses: pending · in-progress · awaiting-evidence · done · deferred: <reason> · skipped: <reason>

## Key Decisions

| Date | Phase | Decision | Rationale |
|---|---|---|---|
| 2026-12-05 | intake | Entry order: Phase 1 (gate, quick — job mostly confirmed) → Phases 2-5 on the Learnings flow first, then key screens | User flagged confusing flows + dead interactions + visual polish; Learnings is the flow they use most |
| 2026-12-05 | intake | Phase 7 skipped, Phase 8 deferred | No upsell surfaces exist; no slowness reported |
| 2026-12-05 | 1 | Job statement: control-focussed ("find and fix drift from one place, get back to work fast") | User picked control over trust-glance and author-once framings |
| 2026-12-05 | 1 | Lead dimension: emotional (trust that fixes landed); leak: Little Hire | Dead interactions + ambiguous status erode trust; Big Hire already won via Discover/Import |
| 2026-12-05 | 2-3 | Learnings audit 6/10; all sev-2+ findings in scope; merge direction: master-detail becomes the single queue (NeedsAttentionCard removed) | User decision; duplicate queue is the core confusion |
| 2026-12-05 | 3 | Constraint replaces error (slug combobox), undo replaces confirmation (resolve toast) | Norman gulf fixes folded into the same audit findings |
| 2026-12-05 | 9 | Jobs review verdict on Learnings: NOT DONE (7/10). One Thing = find and fix drift from one place; steps-to-value and edge states pass; the slowest moment fails: Review & apply previews all 57 skills server-side for ~20s+ with zero progress. Fix direction: progressive/per-skill preview before extending the journey to other screens | Binary verdict per protocol; the primary CTA leads to an unbounded wait |
| 2026-12-05 | 9 | Review fix shipped: bulk preview now opens instantly and streams one dry-run per skill (concurrency 2) into the dialog; per-item Apply works while later audits run; Apply all waits for the full set; closing cancels the queue. Verified live: 3 rows resolved in seconds, failed skill shows honest reason | Client-side progressive fan-out, no contract change; the unbounded wait is gone |
| 2026-12-05 | 2-3 | Audit extended to Overview (7/10), Health (7/10), Library (6/10); 14 findings recorded in web/DESIGN.md, 8 candidates queued in EXPERIMENTS.md. Headline: Health's security-scan issue list repeats the needs-attention wall pattern; Overview shows contradictory status signals; Library kind filters disagree across surfaces | Audits run before EXP-001 verdict since they are read-only; user still gates which findings get implemented |

## Next Actions

- [x] Phase 1: job confirmed (control-focussed, emotional dimension leads)
- [x] Phases 2-3: Learnings audit (6/10); sev-2+ findings implemented on
  `wt/learnings-ux`, awaiting user re-audit of EXP-001
- [x] Phases 2-3: audit extended to Overview/Health and Library
  (read-only, findings in web/DESIGN.md; implementation gated on user)
- [x] Phase 4-5: refactoring-ui + microinteraction pass on Learnings
  (hierarchy inversion fixed, color-only badges labelled, per-item apply
  feedback, fade-up detail swap, icon-in Done)
- [x] Phases 2-3 findings on Overview/Health/Library implemented
  (all queued items shipped; 2 findings closed as non-defects)
- [x] Phases 4-5: deep pass on Overview/Health/Library done. Refactoring-ui
  scores ~8-9/10 (tokens and hierarchy mostly hold); microinteraction fixes:
  per-row removeScan loading, Library detail fade-up matching Learnings
  convention. Inventory recorded in web/DESIGN.md
- [x] Phases 4-5: Catalog/Integrations/Settings pass on `wt/surfaces-ux`
  (back affordance + breadcrumb + fade-up parity with Library, dropped
  redundant kind badges, compact Filters toggle, H1/casing/copy fixes,
  em dashes). Scores: Catalog 8/10, Integrations 8/10, Settings 9/10.
  Findings + inventory updated in web/DESIGN.md
- [x] Needs-review trust ladder live-verified: injected classifyError
  PUT twice -> run 1 dismissed with "1 check retrying" in UI, run 2
  escalated to open with "Needs review 1" badge; report restored after
