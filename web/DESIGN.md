---
name: Chain Hub
description: Local-first AI workspace control plane — a cool, premium product app that feels simple, trustworthy, and easy to use.
colors:
  primary: "#d9482b"
  accent: "#F4F4F5"
  background: "#FAFAFA"
  surface: "#FFFFFF"
  muted: "#F4F4F5"
  text-primary: "#18181B"
  text-secondary: "#71717A"
  border: "#E4E4E7"
  success: "#10b981"
  warning: "#f59e0b"
  destructive: "#ef4444"
typography:
  display:
    fontFamily: "Geist Variable, Geist, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "0.025em"
  body:
    fontFamily: "Geist Variable, Geist, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.25
  label:
    fontFamily: "Geist Variable, Geist, system-ui, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 500
rounded:
  control: "10px"
  card: "12px"
  pill: "9999px"
spacing:
  base: "8px"
  gap: "12px"
  card-padding: "16px"
components:
  button-primary:
    backgroundColor: "{colors.text-primary}"
    textColor: "{colors.background}"
    rounded: "{rounded.control}"
    height: "2.25rem"
    padding: "0 0.875rem"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.control}"
    height: "2.25rem"
    padding: "0 0.875rem"
  badge-accent:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary}"
    rounded: "{rounded.pill}"
    padding: "0.125rem 0.625rem"
---

# Design System: Chain Hub

## Overview

**Creative North Star: "Signaal"**

Chain Hub is a light, premium product surface: warm paper neutrals, white panels, and a single orange signal for the one action that matters. It should feel closer to a polished admin product (clear, calm, credible) than a marketing landing page or a dark terminal console. Shares the Signaal palette (paper #f2f0eb, ink #1c1d1f, accent #d9482b / #ff8a5b dark) and Geist fonts with apps/chain-hub/site.

**Key Characteristics:**
- Warm paper neutrals; one orange accent
- Geist for UI type; Geist Mono only for literal values (paths, IDs, step indices)
- Tight radii (10px controls / 12px surfaces) — never stadium cards
- Subtle resting elevation; content width constrained for readable line length
- Status sits next to content; primary actions are `w-fit`, never full-bleed by default

## Colors

### Primary
- **Signal Orange** (`#d9482b`, `#ff8a5b` in dark): active nav, focus ring, tinted badges, small signal details (dots, step indices, kind-icon accents)
- **Accent surface** (`#F4F4F5`): hover/selected fills for menus and list rows (not brand orange)

### Neutral
- **Page** (`#FAFAFA`): app background
- **Surface** (`#FFFFFF`): cards, sidebar, popovers
- **Muted** (`#F4F4F5`): secondary fills, current-row tint
- **Ink** (`#18181B`): primary text
- **Slate** (`#71717A`): secondary text
- **Border** (`#E4E4E7`): hairlines

### Named Rules
**The One Signal Rule.** Orange appears only on active nav, focus rings, tinted badges (kind and status chips), and small signal details — never on buttons. Primary actions are solid ink (`bg-foreground`/`text-background`), so the orange stays scarce and meaningful.

**The Tinted-Opacity Badge Rule.** Status badges use low-opacity fills (`border-{hue}-500/20`, `bg-{hue}-500/10`, `text-{hue}-700`).

## Typography

### Hierarchy
- **Wordmark** (`ChainHubLogo` lockup, `h-9` in the sidebar and `h-8` in the mobile bar; mark only when the sidebar is collapsed): shell brand only. The drawn lockup (`ChainHubLogo`, marketing/docs `LogoLockup`) pairs the mark with a lowercase "chain hub" wordmark in Outfit Semibold (OFL) converted to paths, in ink; the mark's dot is the lockup's only orange (One Signal Rule)
- **Page title** (`text-xl font-semibold`): one per screen
- **Row / card title** (`text-sm font-medium` or `font-semibold`)
- **Body** (`text-sm leading-5`)
- **Meta** (`text-xs text-muted-foreground`)
- **Label** (`text-2xs`/`text-xs`, muted): section names and counts in sentence case, untracked; no eyebrow over headings
- **Mono literal** (`font-mono text-xs`): paths, IDs, step numbers

### Named Rules
**The Display Budget.** Geist Mono is reserved for literal values (paths, IDs, step indices) — do not use it for prose or page titles.
**Labels stay sentence case.** Labels, captions, group heads and table heads are the body face a step smaller — never uppercase or letter-spaced, and never an inert eyebrow announcing the section below it.

## Layout

- Sidebar + inset main content; mobile sheet below `768px`
- Sidebar rows share one `.sidebar-glide` highlight that slides to the row under the pointer/focus instead of per-row hover fills (composite rows mark the whole row with `data-glide-row`)
- Main padding `px-4 py-4` → `sm:px-6 sm:py-6`
- Prefer `max-w-3xl` for checklist / reading flows
- Spacing scale only: `gap-2`, `gap-3`, `gap-4`, `gap-6`, `gap-8`

## Elevation & Depth

- **Resting**: soft dual shadow (`shadow-card`)
- **Popover**: medium lift
- **Overlay**: dialogs / sheets

## Shapes

- Controls: `10px` (`rounded-xl`)
- Surfaces: `12px` (`rounded-2xl` token maps to 12px)
- Badges / command chips: `rounded-full`

## Alerts

Inline callouts use `Alert` (`default` | `warning` | `destructive`) with the tinted-opacity badge recipe. Prefer `Alert` over ad-hoc bordered banners.

## Loading

Page-level loading uses `PageSkeleton` variants (`checklist` | `dashboard` | `workspace`) matching the three surface types. Inline panels use `Skeleton`.

## Do's and Don'ts

### Do
- Use semantic tokens only (`bg-background`, `text-foreground`, `border-border`, …)
- Use `KIND_META` for asset-kind icons: the authored set in `components/ui/asset-kind-icons.tsx` (ink linework + signal accent dot; the rules check is drawn in signal). Never substitute a lucide stand-in — and keep the set in sync with `apps/chain-hub/site/src/pages/landing/AssetIcons.tsx`
- Keep orange rare (One Signal Rule)
- Prefer divided lists / stacks over stacks of soft cards for sequential content
- Keep primary buttons `w-fit` unless a form footer truly needs full width

### Don't
- Don't add corner ticks or registration marks to the content area or cards
- Don't use 40px / pill stadium cards on wide layouts
- Don't use parchment/cream neutrals or a second saturated accent
- Don't put marketing-length headlines on utility screens
- Don't full-bleed primary CTAs inside list rows

## UX Audit Findings

Learnings page audit, 2026-12-05 (improve-app phases 2–3). Evidence:
rendered at 1440×900 and 390×844 against the live hub (:2342) with real
data, plus code review of `pages/LearningsPage.tsx` and
`pages/learnings/*`. Score: **6/10** — no catastrophic blockers, but the
page's named content is buried and its triage actions are jargon plus
one-click destructive. Trunk test: fails "what page" (nav `Learnings` ≠
H1 `Skill reflections`) and "what are my options" (three unexplained
verbs).

| Issue | Heuristic | Severity (0-4) | Fix | Status |
|---|---|---|---|---|
| Same queue rendered twice: `NeedsAttentionCard` lists every skill with open reports uncapped (17+ items ≈ 2400px of scroll), while `SkillCollectionList`'s "Open reports" group shows the same set below the fold — the page's named content (reflections + log form) is unreachable at a glance | Minimalist design (N8) / Don't Make Me Think | 3 | One queue: make the master–detail list the single reflection surface, default-filtered to open reports; actions live in the detail pane. Kill `NeedsAttentionCard` or reduce it to a compact banner (count + CTA) | shipped |
| "Mark addressed" clears *all* open reports for a skill in one click — no confirmation, no undo, and it's the ghost (least visible) action; the whole triage queue is one misclick from vanishing | Error prevention (N5); destructive without undo | 3 | Undo via sonner action toast (`resolve` then restore), or move clearing into the fold preview dialog where the consequence is visible; keep it off the row | shipped |
| "Skill slug" in the log form is free text — a typo creates an event bound to a nonexistent skill (the "no skill" badge exists precisely because this happens) | Recognition over recall (N6) / error prevention | 3 | Combobox/datalist of hub skills (already in memory via `hubSkills`), free entry still allowed | shipped |
| Jargon cluster: "Fold into skills", "Audit skill", "Mark addressed", "reflections", "quiet" — needs a two-line manual in the card header to be usable | Don't Make Me Think (K1) | 2 | Rename to user language ("Apply learnings to skills", "Review skill", "Dismiss") and delete the explainer paragraph | shipped |
| Nav label "Learnings" vs page H1 "Skill reflections" — clicked link and title don't match | Trunk test (K4) | 2 | Pick one term for nav + H1 (recommend "Learnings") | shipped |
| Row layout is content-dependent: rows without a summary right-align actions, rows with a summary wrap them below-left — same list, two rhythms | Consistency (N4) | 2 | Fixed row template: actions always in the same slot regardless of summary length | shipped |
| "Log event" silently no-ops when skill or summary is empty — no error, no hint | Error diagnosis (N9) | 2 | Disable submit until both fields non-empty, or inline hint on attempted submit | shipped |
| Failure and correction badges share the same amber `warning` variant; type is text-only | Consistency (N4) | 1 | `failure` → destructive variant, `correction` → warning, `note`/`success` → default | shipped |
| "Audit skill" navigates to Library with no return path | User control (N3) | 1 | Breadcrumb or "Back to learnings" affordance from the audit view | shipped |
| Fold preview dialog (`FoldPreviewDialog`) and apply flow | — | inspected | Bulk preview opens instantly and streams per-skill dry-runs in; per-skill path from the detail card | shipped |

Working as intended (no findings): skeleton loading state, error state
with retry, disabled-module empty state, real `<button>`s and labelled
inputs, quiet-group collapsed disclosure, trend-badge tooltip, "Not in
your hub" state.

### Overview (`/`), 7/10

Audited 2026-12-05 (rendered + code). Trunk test nearly passes; the
main leaks are contradictory status signals in one viewport and the
same nav-vs-H1 naming drift Learnings had.

| Issue | Heuristic | Severity (0-4) | Fix | Status |
|---|---|---|---|---|
| Nav "Overview" vs page H1 "Hub status" | Trunk test (K4), same pattern as Learnings had | 2 | One term for nav + H1; "Overview" matches nav and the job | shipped |
| "49 issues need attention" banner directly above "No structural issues detected.", the banner counts hub issues (skill updates, security, drift) while the Health card counts structural only; reads contradictory in one viewport | Don't Make Me Think (K1), status visibility (N1) | 2 | Banner names the kinds ("49 skill/security issues"), or Health card acknowledges them ("Structure OK; see Health for 49 non-structural issues") | shipped |
| `Initialized` stamp renders `toLocaleString()` ("06/08/2026, 01:10:06"), ambiguous day/month order plus seconds noise on a status page | Match the real world (N2) | 1 | Locale-aware date without time (or relative), same fix as Library `Updated` lines | shipped |
| Asset-kind grid leaves 3 empty cells on the second row (7 kinds in a 5-column grid) | Aesthetic (N8) | 1 | Acceptable as-is; alternatively `auto-fit` grid so the second row fills | accepted |

Working as intended: issue banner links straight to Health (jump-to-fix),
kind tiles deep-link into filtered Library, setup alert only when needed,
skeleton + error + empty states present.

### Health (`/health`), 7/10

The jump-to-fix pattern is the best realisation of the job so far: every
subsystem card and every issue links to the surface that fixes it.
The leak is volume: the Security scans issue list repeats the old
NeedsAttention wall-of-items pattern.

| Issue | Heuristic | Severity (0-4) | Fix | Status |
|---|---|---|---|---|
| "Open issues: Security scans" renders every finding as a card (45+ in practice), one per asset, in a 3-column grid, undifferentiated wall, no grouping, no compact view, each card's only action is "Open in Library" | Minimalist design (N8); same pattern class as the removed NeedsAttentionCard | 2 | Compact row list grouped by kind, or cap visible items behind an expander; bulk "open all in Library" is out of scope, per-item deep link is enough | shipped |
| "Skills & updates" mixes severities in one status: "2 problems with tracked skills" (error) sits next to "2 updates available" (informational); when only updates exist the badge still needs checking | Status visibility (N1) | 2 | Verify server-side: updates-available alone should yield warning at most, never error | verified, no change needed |
| Metric label "~/agents drift" is filesystem jargon without explanation | Don't Make Me Think (K1) | 2 | Plain-language label ("~/.agents skills not yet imported") or tooltip explaining drift | shipped |
| "Remove record" deletes a scan record instantly, no confirmation or undo (low blast radius: a rescan recreates it) | Error prevention (N5) | 1 | Acceptable, or reuse the delayed-commit undo pattern from Learnings | accepted |

Working as intended: per-subsystem Open links (Library/Integrations/
Settings) map issues to the owning surface, Re-check button with loading
state, per-issue actions (Retry update, Relink, Unlink, Import) with
loading + toast feedback, `title` tooltips on truncated metric values,
empty state when all subsystems pass.

### Library (`/library`), 6/10

Master–detail browse works and every card is a real button with full
a11y names. The leaks are filter-surface inconsistency and duplicated
provenance rendering on upstream cards.

| Issue | Heuristic | Severity (0-4) | Fix | Status |
|---|---|---|---|---|
| Kind filters disagree across surfaces: sidebar submenu lists all 7 kinds (incl. Prompts, Hooks), the page pill row shows only the 5 kinds with assets, Prompts/Hooks reachable only via sidebar | Consistency (N4) | 2 | Pick one rule: show all 7 pills with 0 counts (matches Overview tiles + sidebar) or drop empty kinds from the sidebar submenu too | resolved, not a defect: the pills are section anchors, not filters; sidebar + `?kind=` filtering cover empty kinds |
| "Upstream-owned" rendered twice on upstream cards: once as badge, once as standalone text line under the name | Minimalist design (N8) | 1 | Drop the standalone line, keep the badge | invalid: second line is the badge wrapping, not a duplicate |
| "Mcp" pill vs "MCP" in sidebar, Overview tiles and copy, casing inconsistent | Consistency (N4) | 1 | Uppercase everywhere | shipped |
| "Review 119" tab label is terse jargon, unclear what "Review" scopes until clicked | Don't Make Me Think (K1) | 1 | Rename to "Needs review" or add a one-line hint when the tab is active | shipped |
| `Updated 24/09/2026` uses locale order (same ambiguity as Overview `Initialized`) | Match the real world (N2) | 1 | One shared date formatter (e.g. "24 Sep 2026") across surfaces | shipped |
| Filter chrome stacks 7 controls before content: tabs, kind pills, ownership pills, sort/status/time selects, search | Minimalist design (N8) | 1 | Acceptable for a power surface; could demote status/time selects into an overflow filter | accepted |

Working as intended: search + ownership + status + time filters combine,
cards expose path/source/provenance with deep links, Create/Discover/
Analyze actions carry aria-labels, sort combobox is a real select.

### Catalog (`/catalog`), 8/10

Audited 2026-12-06 (rendered + code). Master–detail browse with grouped,
paged sections works; the leaks were repeated chrome and the same weak
back affordance Library had before its fix.

| Issue | Heuristic | Severity (0-4) | Fix | Status |
|---|---|---|---|---|
| Detail panel had no desktop back path: mobile-only arrow (`xl:hidden`) plus a lone unlabeled X | User control (N3); same defect class Library had | 2 | Labeled "Back to catalog" ghost button + breadcrumb (`Catalog / Skills / name`, kind links to filtered view) | shipped |
| Every card repeated its kind badge while the group header already names the kind ("Skills (550)" + "Skill" on all 550 cards) | Minimalist design (N8) | 2 | Drop the per-card kind badge; the icon stays as the scanning aid | shipped |
| Compact master column stacked 4 filter controls before content (tabs + category/tag/sort selects) | Minimalist design (N8) | 2 | Demote the three selects behind a "Filters" toggle with an active-count badge, mirroring LibraryToolbar | shipped |
| Detail panel entered with no motion (Library and Learnings panels got `fade-up` earlier) | Consistency (N4) | 1 | `animate-[fade-up_200ms]` on the card + keyed remount per selection | shipped |
| Scan-fail copy used an em dash | Writing style | 1 | Rewritten | shipped |

Working as intended: stale-catalog warning banner with retry, per-entry
Install loading scoped to `install.variables === selected`, scroll-fade
edges on the list, Esc closes the panel, empty-filter state copy.

### Integrations (`/integrations`), 8/10

| Issue | Heuristic | Severity (0-4) | Fix | Status |
|---|---|---|---|---|
| Nav "Integrations" vs page H1 "Linked editors" | Trunk test (K4), third instance of the same naming drift | 2 | One term: "Integrations" | shipped |
| Supported-kind badges rendered `variant="accent"` on every editor row, a wall of orange against Signaal's one-accent rule | Aesthetic (N8) | 2 | Neutral `default` variant; unsupported kinds still carry line-through + opacity + sr-only note (not color-only) | shipped |
| Row grid declared a second `auto` column that holds nothing | — | nit | Removed dead track | shipped |
| Two em dashes in CloudBackupCard toast copy | Writing style | 1 | Rewritten | shipped |

Working as intended: Connected/Not connected/Not installed badge trio
with icon + label (not color-only), connect pulse on pending, icon-in on
the Connected flip, `title` + relative time on last sync, destructive
Disconnect demoted to ghost, conflict resolver scoped inside the card.

### Settings (`/settings`), 9/10

| Issue | Heuristic | Severity (0-4) | Fix | Status |
|---|---|---|---|---|
| Section "AI for prompts" but the description says it drafts *any* Library asset; heading lagged the feature's scope | Match the real world (N2) | 2 | Rename to "AI providers"; provider badge now shows the option label ("Mistral") not the raw id | shipped |
| Learnings toggle copy still used retired jargon ("AI folds", "fold are blocked") | Consistency (N4) | 2 | Rewritten in Learnings-page terms ("AI apply runs", "capture, review and apply") | shipped |
| Checkbox label "Learnings" repeated the section heading without naming the state | Toggle labels reflect the on-state | 1 | "Enable learnings" | shipped |
| Save button was generic "Save settings" | Button labels name the object | 1 | "Save AI settings" | shipped |

Working as intended: one action per section, theme group uses real
buttons with pressed state, API-key inputs are password type with
configured-hint, skeleton/error/empty states present.

## Microinteraction Inventory

| Interaction | Trigger/Rules/Feedback/Loops | Fix | Status |
|---|---|---|---|
| Learnings detail pane swap | select row -> whole card fade-up (200ms, keyed remount) | convention set | shipped |
| Fold preview per-item Apply | click -> loading only on the in-flight skill; Done gets Check + icon-in | applyingSkill prop | shipped |
| Library detail panel | select asset -> panel fade-up (200ms, keyed remount on `kind:name`); editor state is lifted so remount is safe | same convention as Learnings | shipped |
| Health per-issue actions | Retry update/check, Unlink already scope loading to `variables === name`; Remove record was `isPending` global -> every row spun | scope loading to `variables?.kind+name` | shipped |
| Health Re-check | click -> Button loading on `isFetching` | working as intended | n/a |
| Library search/sort/status/time | every keystroke re-filters 202 assets client-side; cheap enough, no debounce needed | working as intended | n/a |
| Kind section anchors | click -> `scrollIntoView({behavior:'smooth'})` | working as intended | n/a |
| Overview tiles/banner | hover `bg-muted/50` + focus-visible ring | working as intended | n/a |
| Catalog detail panel | select entry -> panel fade-up (200ms, keyed remount on selectedKey); Esc + labeled back + breadcrumb exit | same convention as Library | shipped |
| Catalog install | click -> loading on the in-flight entry only (`install.variables === selected`) | working as intended | n/a |
| Integrations connect | click -> Connect button loading, per-editor badge pulses while pending, Connected gets icon-in | working as intended | n/a |
| Settings theme/save/toggle | pressed theme button, Save loading, checkbox disabled while pending | working as intended | n/a |
