# Customer

Solo developer running a personal local hub across multiple AI coding
editors. Source: `web/PRODUCT.md` (Users, Evidence on Hand) — the user is
the user; evidence is own daily usage.

## Job Statement

> When my AI editors drift out of sync or guidance goes missing, I want to
> find and fix it from one place, so I can get back to work fast.

Control-focussed framing, confirmed 2026-12-05. The alternative framings
(trust-at-a-glance, author-once-sync-everywhere) are real secondary jobs
but not the lead: the dashboard is *hired* when something is wrong or
feels wrong.

## Job Dimensions

| Dimension | The job | Where the app underdelivers |
|---|---|---|
| Functional | Find drift/missing/broken assets across editors and repair them from one place | Fixes are scattered: Health lists issues, Library edits assets, Integrations shows per-editor status. A found issue may not lead straight to the place that resolves it |
| Emotional | Feel confident that after a fix, every editor is *really* in sync | **Worst dimension (confirmed).** Dead interactions give no feedback that an action landed; ambiguous status erodes trust ("Synced?" vs a visible, recent, per-editor truth) |
| Social | Be seen as someone with a tidy, deliberate setup | Low stakes for a solo local tool; the premium Signaal direction already carries it |

Lead implication for all later phases: every fix must end in *visible,
confirmable* sync state — feedback is the job, not decoration.

## Competing Alternatives

| Alternative | Why hired | Weakness |
|---|---|---|
| Hand-maintained per-editor config files (status quo) | Zero setup, already there | Drift is invisible until it bites mid-work |
| Dotfiles repo + symlinks | Versioned, familiar | Does not translate to each editor's native format; still manual |
| Editor-native sync (per-editor account sync) | Built-in, no install | Per-editor only; no cross-editor source of truth |
| Non-consumption: let configs drift | Free | Inconsistent agent behavior across editors |
| The `chain` CLI itself (`status`, `validate`, `capture`) | Same machine, same truth | The dashboard must win on glanceable find-and-fix, not mirror the terminal |

## Hire Moments

- **Big Hire** (won): initial setup + Discover/Import — the user's real
  assets already live in the hub.
- **Little Hire** (the leak, confirmed): the reflexive reach when
  something feels off, plus daily Learnings use. Open question for the
  audits: does the dashboard get reached first, or the terminal/editor?

## Forces of Progress

- **Push:** drift bites mid-work; a skill silently missing in one editor.
- **Pull:** one place that shows truth and fixes it.
- **Anxiety:** "will the hub overwrite my hand-tuned editor files?" —
  answered by the sync gate + `backups/`; must stay visible in UX copy.
- **Habit:** muscle memory of editing `~/.claude` / `.cursor` directly —
  the dashboard must be *faster* than that reflex, not just nicer.
