# Changelog

## [1.2.0](https://github.com/usechainhub/chain-hub/releases/tag/chain-hub-v1.2.0) (2026-12-09)


### Features

* **cli:** add `chain uninstall` command with editor teardown (3d2b9fb8)
* **cli:** add `chain skill unlink` to detach upstream-tracked installs, with a Library provenance card (f7e81175)
* **hub-web:** rework Learnings into a single review queue with per-skill review & apply, streamed bulk fold previews and tightened copy (a99f2304, a5630980, 3a11ee39, 8a55d2d3, 2ec005de)
* **hub-web:** surface upstream contributions and PR state on Learnings; deep-link prepared contributions to the GitHub PR form; issue-first contributions show as awaiting maintainer (f109a414, 7f6af66c, 881d90c2)
* **hub-web:** trust-tiered needs-review automation (4141dfa6)
* **hub-web:** library master-detail layout polish with a visible back-to-list affordance, sort and activity filters, and skill updates in a scrollable modal with search (de0e5d94, da455371, 5b5d7be5, 1f45a966)
* **hub-web:** dismissable detail panels on desktop (0725eaad, 63e8d151)
* **hub-web:** implement overview, health and library audit findings plus a phase 4-5 microinteraction pass (ba6f3352, 18bb480d)
* **hub-web:** catalog, integrations and settings polish pass (37e1c3b7)
* **hub-web:** own the UI kit behavior and drop `@base-ui/react` (05f5acdc)
* **storage:** make the learnings module opt-in for new hubs (bd873b87)
* **storage:** project mcp assets into all connected editors (a129adca)
* **storage:** report and retry unfinished editor updates; cover installs and editor setup in sync recovery (2a95f06a, c0e7cabf)
* **storage:** derive editor support from per-kind handlers (01481acf)
* **server:** accept `*.localhost` and browser-extension origins in the request guard (245faf91, 4bdaddc3, 6c95f02f, 28716b79)
* shift dev ports per worktree slot so parallel checkouts never collide (ba313217)


### Bug Fixes

* **server:** keep the sync marker when a change fails halfway so sync can resume (5238b412)
* **cli,server:** stop the double build race and git test timeouts (56d4989b)
* **storage:** keep editor copies when a rename or convert fails (09bb0a20)
* **storage:** stop unknown asset kinds becoming Cursor rules (090157d6)
* **storage:** treat hub-internal path installs as hub-owned, not upstream (06cd851b)
* **hub-web:** harden UI accessibility, heading hierarchy and error recovery (b31271e2)
* **hub-web:** submenu pointer grace, item registration, menu focus and collapsible animation fixes (41b3266d, e7396bac)
* **cli:** make hub.test.ts worktree-port aware (f469488a)


## [1.1.1](https://github.com/usechainhub/chain-hub/releases/tag/chain-hub-v1.1.1) (2026-11-13)


### Bug Fixes

* **cli:** stop caching the hub-web build and fix turbo filters after the npm scope rename (de108f9c)


## [1.1.0](https://github.com/usechainhub/chain-hub/releases/tag/chain-hub-v1.1.0) (2026-11-13)


### Miscellaneous

* **cli:** publish the CLI as `@usechain/chain-hub` under the usechain org and normalize `repository.url` for npm (27100414, 5eb2add3)
* **cli:** ship README and LICENSE in the npm package (c3c1fbf7)


## [1.0.0](https://github.com/martijnbokma/chain-hub/compare/chain-hub-v1.0.0-beta.1...chain-hub-v1.0.0) (2026-10-26)


### Features

* **docs:** enhance documentation and add Playwright testing support ([27c7655](https://github.com/martijnbokma/chain-hub/commit/27c7655ae1fb57f2a3076d53fa04e8dfc5b7b967))
* **hub-web:** add agents skills drift detection and import functionality ([4bcaeb6](https://github.com/martijnbokma/chain-hub/commit/4bcaeb6b21caf8cca6f17c6f150eea0a08d27688))
* **hub-web:** enhance development scripts and UI components for improved user experience ([e256362](https://github.com/martijnbokma/chain-hub/commit/e25636243a492844d1662cdf56127a1449634d24))
* **hub-web:** enhance documentation, update dependencies, and improve UI components ([a545aa1](https://github.com/martijnbokma/chain-hub/commit/a545aa1efdf83a5fda00e132bcca14bca0524cf9))
* **hub-web:** enhance routing and UI components for improved user experience ([4d054e1](https://github.com/martijnbokma/chain-hub/commit/4d054e1ab2c229f495a2332695682c309e9e6634))
* **hub-web:** implement Markdown source editor and enhance skill management ([786534c](https://github.com/martijnbokma/chain-hub/commit/786534c2e9f072ce5e51d9fad92d67c0c437e4a9))
* **hub-web:** relink, retry-check and fork flows in Library ([d0500fd](https://github.com/martijnbokma/chain-hub/commit/d0500fd3daa1840b7ea42fff0934ad3a4d998841))
* **storage:** add catalog sources and installs on a unified assets-lock ([0361725](https://github.com/martijnbokma/chain-hub/commit/03617257a46624a2554fb0b9d11cda6d08bc5d1b))
* **storage:** add GitHub-backed cloud backup sync ([0b101cc](https://github.com/martijnbokma/chain-hub/commit/0b101ccf782ef46f24c76e885d379122cc3694a3))
* **storage:** cache skill update checks and surface available updates ([9dd140f](https://github.com/martijnbokma/chain-hub/commit/9dd140f659889012a590aeaca6ca898117e212e4))
* **storage:** check git skill updates via git ls-remote and expose cli and api ([71e3296](https://github.com/martijnbokma/chain-hub/commit/71e32968ee1ad7cef3579976318451c9804ce433))
* **storage:** let users mark skill learnings as addressed ([ce6e07b](https://github.com/martijnbokma/chain-hub/commit/ce6e07b28d36547b1bf882760f8ead31a7d0f6d3))
* **storage:** replace symlink editor integration with native adapters ([934f745](https://github.com/martijnbokma/chain-hub/commit/934f7452dc47844c27f2094cc242f2e1f95d3b63))
* transition to Bun and enhance project structure for Chain Hub v2 ([9fcea26](https://github.com/martijnbokma/chain-hub/commit/9fcea26e5e3e3089e12d99e74450e3c6864f9fe4))


### Bug Fixes

* **cli:** load yaml at runtime instead of bundling it ([c24a535](https://github.com/martijnbokma/chain-hub/commit/c24a535417240db6f117c5627da6f05963122021))
* **cli:** print readable errors, add --version and validate input ([ac47b09](https://github.com/martijnbokma/chain-hub/commit/ac47b09dca87d2028b431ed4bc6899b081ae83d5))
* **cli:** prioritize workspace web build and respect configured browser ([5e09349](https://github.com/martijnbokma/chain-hub/commit/5e09349013fd0133b7331a9a3986a9b230749051))
* **cli:** run when started through the npm bin symlink ([c84726b](https://github.com/martijnbokma/chain-hub/commit/c84726bb1b43a23228626b7064fd4baa1f682eba))
* **contracts:** upgrade zod to 4.6.7 to clear Dependabot alerts ([b151ee6](https://github.com/martijnbokma/chain-hub/commit/b151ee65f2a801ab496a9de39d6f9ce8eba02dd2))
* **storage,server,cli:** harden asset paths and CLI input ([27fa0da](https://github.com/martijnbokma/chain-hub/commit/27fa0da6c36ac6a64d21ee6a10b399457da91f76))
