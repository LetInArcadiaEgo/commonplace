# PROGRESS

Gate checklist for the Commonplace build. Items are checked only when evidence
(actual command output) has been produced in-session. Full phase specs live in
`build-prompt.md`; this file is how a fresh session resumes.

## Phase 0 — Scaffold and fixtures — DONE (commit 883ddfc)
- [x] Tree matches build-prompt layout (public/, tests/, fixtures/, scripts/)
- [x] git init done; .gitignore covers node_modules, screenshots/, .DS_Store
- [x] CLAUDE.md written, under 40 lines (31 lines)
- [x] Fixture has UTF-8 BOM at file start (xxd: efbbbf)
- [x] Fixture uses CRLF line endings throughout (56/56 lines)
- [x] Fixture has four books (grep unique title lines = 4)
- [x] Fixture: title with internal parentheses (Ghalib … (Annotated))
- [x] Fixture: author written `(Tolstoy, Leo)`
- [x] Fixture: entry with `page N | Location A-B` (6 lines match)
- [x] Fixture: entry with `Location` only (no page) (5 lines match)
- [x] Fixture: one multi-line highlight body (Ghalib couplet)
- [x] Fixture: one `Your Note` entry
- [x] Fixture: one `Your Bookmark` entry
- [x] Fixture: clipping-limit entry with canonical body
- [x] Fixture: overlapping-location re-edited pair (1523-1525 / 1523-1527)
- [x] Fixture: one exact duplicate entry (impediment quote ×2)
- [x] Fixture: one entry with an empty body (page 70 / Location 850-851)
- [x] Initial commit `phase 0: …` (883ddfc)

## Phase 1 — Parser (TDD) — DONE
- [x] tests/parser.test.js covers every fixture case (18 tests)
- [x] Tests shown failing first (import failure against stub, pass 0 fail 1)
- [x] Tests shown passing after implementation (18 pass, 0 fail)
- [x] parser.js: BOM strip, CRLF normalize, split on `==========`
- [x] Author = last parenthetical; titles with internal parens survive
- [x] Type detection: Highlight / Note / Bookmark; page optional;
      `Location A-B` or `Location A`; date → naive ISO via explicit regex
      (Safari Date.parse too strict to rely on), rawDate kept on failure
- [x] Bodies: preserved newlines; clipping-limit and empty counted + dropped;
      unrecognized retained raw; parser never throws
- [x] id = 64-bit FNV-1a hex of title|author|start-end|text (inline, BigInt)
- [x] bookKey = lowercased whitespace-collapsed `title|author`
- [x] scripts/inspect.mjs prints totals/per-book/skipped; fixture output sane
      (11 entries, 7 highlights / 4 books, 1 note, 1/1/1 skipped, 0 unrecognized)
- [x] Commit `phase 1: …`

## Phase 2 — Data and logic layer (TDD) — DONE
- [x] dedupe.js: exact id skip tested (store + within-batch)
- [x] dedupe.js: family rule (bookKey + location overlap + containment or
      ≥0.9 bigram-Dice char overlap → longest text wins, tie = latest
      addedAt, null addedAt loses) tested
- [x] dedupe.js: survivor inherits favorite/hidden from family members
- [x] dedupe.js: report shape { newCount, mergedCount, clippingLimitCount,
      perBook } tested; applyMerge pure helper for consumers
- [x] cycle.js: Fisher–Yates full coverage before any repeat tested
- [x] cycle.js: reshuffle on exhaustion, no immediate repeat (50 PRNG seeds)
- [x] cycle.js: rebuild preserves unseen-first incl. new ids; removed drop out
- [x] db.js: IndexedDB `commonplace` v1, highlights (bookKey/hidden indexes)
      + kv; short txns; flags stored 0/1 (booleans invalid as IDB index keys)
- [x] backup.js: versioned envelope; round-trip lossless; rejects bad payloads
- [x] Idempotency: fixture parsed+merged twice → second newCount === 0;
      hidden flags survive re-import
- [x] All unit tests green: 44 pass / 0 fail (shown failing first: 18/3 suites)
- [x] Commit `phase 2: …`

## Phase 3 — Design tokens — DONE
- [x] DESIGN.md Pass 1: palettes (light paper/ink, dark warm charcoal),
      type roles (Literata quotes, system UI chrome), spacing scale,
      three type tiers (≤140 / 141–400 / >400 truncated ~380 + More),
      signature highlighter swipe (400ms total, CSS-only, reduced-motion off)
- [x] DESIGN.md Pass 2: critique visible with 3 real revisions (paper moved
      off banned-cream lookalike; both muted inks darkened/lightened for AA);
      banned pairs avoided; accent discipline verified
- [x] WCAG AA contrast: 8 pairs computed by script, all PASS (recorded table)
- [x] Literata variable latin woff2 (roman+italic, ~110KB each) self-hosted
      in public/fonts/ with OFL.txt; license noted in README
- [x] @font-face with font-display: swap in app.css, plus full token layer
- [x] Commit `phase 3: …`

## Phase 4 — UI — DONE
- [x] Hash routes: #/, #/library, #/book/:key, #/import, #/settings
      (+#/onboarding); navigation vs in-place re-render distinguished
- [x] Quote screen: centered quote, title—author bottom, tap/swipe-left next,
      type tiers + truncate/More, action row (copy, share+fallback, star, hide)
- [x] Hide = instant with undo toast
- [x] Filter bottom sheet: All / Favorites / books with counts, multi-toggle,
      persisted, cycle rebuilds; focus preserved across re-renders
- [x] Library: book list → detail by location.start; diacritic-insensitive
      search (verified with IMPÉDIMENT → impediment)
- [x] Import: file input + drag-drop + paste fallback; report format
      `+N new · M merged · K clipping-limit skipped` + per-book; backup nudge
- [x] Settings: theme seg control, export/restore backup, storage estimate,
      persist status line, about
- [x] Onboarding: standalone detection, A2HS instructions with share glyph
      and the separate-storage why; tab import soft-warned not blocked
- [x] Empty states directive; a11y floor (focus-visible, aria-labels/pressed,
      44px targets, reduced-motion kills swipe + transitions)
- [x] window.__seedForTests gated to localhost/127.0.0.1
- [x] Playwright smoke at 390×844: 14/14 checks (onboarding install-first,
      seed 5, quote renders, advance ×2 distinct, filter toggle + narrowed
      pool, 4 books, search + folding, reading order, import affordances);
      6 screenshots reviewed against DESIGN.md → fixed sun-like gear icon and
      webkit-blue search-cancel button
- [x] Commit `phase 4: …`

## Phase 5 — PWA and iOS integration — DONE
- [x] manifest.webmanifest: names, standalone, DESIGN.md colors, 192/512 +
      maskable icons, description, scope
- [x] Icon SVG master (paper square, Literata C, one yellow stroke);
      180/192/512/maskable PNGs rasterized via Playwright + self-hosted
      woff2 (full-bleed squares — no black corners under iOS masking)
- [x] index.html head: viewport-fit=cover, apple-touch-icon, apple-mobile-
      web-app metas, per-scheme theme-color, SVG favicon
- [x] CSS: 100dvh, safe-area insets, touch-action manipulation, no tap flash
      (all present in app.css since Phase 4)
- [x] sw.js: commonplace-v1 cache, full-shell precache, cache-first
      same-origin, activate cleanup, SKIP_WAITING message; app.js shows
      "Update ready — Reload" toast; first-visit claim does NOT reload
- [x] Precache list matches every file in public/ — scripts/verify-precache.mjs
      PASS (27 files on disk = 27 entries + './')
- [x] Offline reload works: Playwright setOffline(true) → reload renders,
      28 cache entries, Literata loads from cache
- [x] storage.persist() requested after first successful import
      (commonplace:imported event); outcome surfaced in Settings
- [x] Lighthouse: current major needs Node ≥20.10 (this env: 20.6.1);
      ran lighthouse@11.7.1 instead → PWA category score 1.0
      (installable-manifest, maskable-icon, splash-screen, themed-omnibox,
      content-width, viewport all pass)
- [x] Smoke suite re-run after SW wiring: 14/14
- [x] Commit `phase 5: …`

## Phase 6 — Adversarial review, README, deploy
- [x] Fresh-context review: 4 reviewer agents (data/UI/PWA/logic lenses,
      reading only PRD + build prompt + shipped code) + a skeptic verifier
      per finding. 13 confirmed findings (8 distinct), 0 refuted, all fixed:
      1. HIGH store.js: progressive re-edit chain wrote superseded
         intermediate survivor to IDB (memory/DB divergence) → new pure
         mergeWrites() in dedupe.js, regression-tested (chain in one batch
         and across store+import)
      2. parser.js: separator matched any '='-run, corrupting bodies with
         heading underlines → /^={10}\s*$/m, regression-tested
      3. library.js: hide/unhide toast inverted (setHidden mutates before
         the check) → capture intent first
      4. store.js: undo-hide that emptied the pool left empty state stuck
         → advance on unhide when currentId null
      5. store.js: import that merges away the displayed quote stranded a
         dead currentId → advance when current id vanishes
      6. quote.js: tap-to-advance only on center stage → whole screen
         (PRD "tap anywhere"), interactive elements excluded
      7. quote.js: all-hidden empty state blamed the filter with a no-op
         button → dedicated message + Library link
      8. app.css: toast Undo/Reload under 44px floor → 44px min target;
         yellow leaked into filter-active dot + drag state → ink/paper
- [x] Full suite re-run after fixes: 47 pass / 0 fail (new tests shown
      failing first); smoke 14/14; offline re-verified
- [x] README: run locally, install steps, update ritual, backup habit,
      app update flow, deploy steps, font license note
- [x] Deploy: user chose wrangler direct upload; user completed OAuth in
      their browser; `wrangler@3 pages deploy public` uploaded 28 files.
      Live URL from command output: https://commonplace-anw.pages.dev
      (wrangler v4 needs Node ≥22, env has 20.6.1 → pinned wrangler@3)
- [x] Live verification (Playwright vs production HTTPS): onboarding
      renders, SW activated, 28 entries precached, Literata loads,
      zero page errors
- [x] Handoff message: URL, install steps, import-inside-app, backup export
- [x] Definition of done: final `node --test` 47 pass / 0 fail; inspect.mjs
      works on fixture; zero runtime deps (grep: no external URLs, no
      node_modules refs, all imports relative — PASS); onboarding
      install-first; import idempotent (tested); backup round-trips
      (tested); offline works (verified locally + SW precache live);
      deployed with URL confirmed from real command output; final commit.
      Remaining on the user: install on the iPhone and confirm with the
      real My Clippings.txt.

## Decisions and deviations
- 2026-07-15: Name locked as Commonplace; favorites+hide IN v1; typed notes
  parsed and stored, not displayed (v2). Per build-prompt resolutions.
- 2026-07-15: Added root package.json with only {"type":"module"} + test
  script so node --test treats tests/*.js as ESM. Not a dependency; nothing
  in public/ references it.
- 2026-07-15: addedAt is naive local ISO ("2025-03-04T23:12:45", no zone) —
  parsed by explicit regex because Safari's Date.parse rejects Kindle's format.
- 2026-07-15: googlefonts/literata GitHub repo ships only full-glyph-set
  woff2 (~396KB each); took the latin-subset variable woff2 from Google
  Fonts' own served files instead (~110KB each, same upstream project,
  same OFL). Dev-time download only; runtime is fully self-hosted.
- 2026-07-15: Icon PNGs rasterized with Playwright/Chromium loading the
  self-hosted Literata woff2 (rsvg/ImageMagick would need the font installed
  system-wide). Recipe mirrors public/icons/icon.svg; regenerate with the
  session script if the master changes.
- 2026-07-15: Lighthouse latest incompatible with Node 20.6.1 (import
  attributes); pinned lighthouse@11.7.1 for the audit — also the last major
  with the PWA category (removed in v12).
- (log further decisions here as they happen)
