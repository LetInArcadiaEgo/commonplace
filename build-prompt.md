# Commonplace — Build Instructions for Claude Code

You are building **Commonplace**, a private installable web app (PWA) that resurfaces Kindle highlights as random quotes on an iPhone. Before writing anything, read `commonplace-prd.md` in this directory **in full**. It is the source of truth for scope and behavior. Where this document is more specific than the PRD, this document wins — it includes decisions made after the PRD was written.

**Decisions resolving the PRD's open questions:** the name is Commonplace. Favorites and hide are IN scope for v1. Typed Kindle notes are parsed and stored but not displayed (v2). Do not build anything from the PRD's "v2 parking lot."

---

## 0. Non-negotiable constraints

1. **Zero runtime dependencies, zero build step.** Shipped code is plain HTML, CSS, and JavaScript ES modules. No frameworks, no bundlers, no npm packages in production, no CDN requests at runtime. If you believe a dependency is truly blocking, stop and ask — do not add it.
2. **Dev-only tooling is allowed** and must never leak into shipped files: Node's built-in test runner (`node --test`), a local static server, Playwright via `npx` for smoke tests if available, and any CLI for one-time icon/font generation.
3. **Target platform:** iOS Safari as an installed home-screen PWA. Design and test at 390×844 logical px. Desktop browsers must work but the iPhone is primary.
4. **Privacy:** no analytics, no external requests at runtime, no accounts. All data lives in IndexedDB on the device.
5. **Node ≥ 20 assumed** for tests and scripts (uses `node:test` and `crypto` built-ins only).

## 1. How to work

- **Work in the numbered phases below, strictly in order.** At the start of each phase, re-read `PROGRESS.md` and the relevant PRD section, then state a short plan (5–8 lines) for the phase before writing code.
- **Every phase ends with a gate.** Run the gate checks and **paste the actual command output as evidence**. Never assert success without evidence. If a gate fails, fix it before moving on.
- **Commit at every gate** with message `phase N: <summary>`. Checkpoints are not git; git is the record.
- **Maintain `PROGRESS.md`:** a checklist of every gate item across all phases, checked off as evidence is produced, plus a short "decisions and deviations" log. This file is how a fresh session resumes; keep it current.
- **Test-first for all pure logic** (parser, dedupe, cycle, backup): write failing tests, show them failing, implement, show them passing.
- **Stop and ask the user** before: adding any runtime dependency, deviating from the PRD or this document, or anything requiring credentials/accounts (this will happen at deploy).
- **If the same check fails three times for the same underlying reason, stop.** Describe the blocker and your best hypothesis instead of thrashing.
- Keep `CLAUDE.md` under 40 lines: commands, constraints summary, and pointers to `PROGRESS.md` / Appendix A. Do not let it bloat.

---

## Phase 0 — Scaffold and fixtures

Create this structure:

```
public/                     ← the deployable site, and nothing else
  index.html
  css/app.css
  js/  (app.js, parser.js, dedupe.js, cycle.js, db.js, backup.js, ui/…)
  sw.js
  manifest.webmanifest
  fonts/   icons/
tests/                      ← node --test files
fixtures/MyClippings.sample.txt
scripts/inspect.mjs
CLAUDE.md  PROGRESS.md  DESIGN.md  README.md
```

`git init`, write `.gitignore` (node_modules, screenshots/, .DS_Store), write `CLAUDE.md` and a complete `PROGRESS.md` gate checklist for all phases.

**Fixture requirements.** `fixtures/MyClippings.sample.txt` must be a realistic file (see Appendix B for the format) containing at least: a UTF-8 BOM at file start; CRLF line endings throughout; four books; one title containing its own parentheses, e.g. `Ghalib: Selected Poems (Annotated) (Frances W. Pritchett)`; one author written `(Tolstoy, Leo)`; entries with `page + Location` and with `Location` only; one multi-line highlight body; one `Your Note` entry; one `Your Bookmark` entry; one clipping-limit entry whose body is ` <You have reached the clipping limit for this item>`; two overlapping-location entries for the same book where the later one has a longer text (a re-edited highlight); one exact duplicate entry; one entry with an empty body.

**Gate 0:** tree matches the layout; fixture verifiably contains every case above (grep evidence); initial commit made.

## Phase 1 — Parser (TDD)

`public/js/parser.js`: a pure, environment-agnostic ES module.

```js
parseClippings(rawText) → {
  highlights: [{ id, title, author, bookKey, text, location: {start, end},
                 page|null, addedAt|null, rawDate }],
  notes: [ same shape ],
  skipped: { bookmarks: n, clippingLimit: n, empty: n, unrecognized: [rawEntry…] }
}
```

Parsing rules: strip BOM; normalize CRLF; split entries on the `==========` separator; line 1 is `Title (Author)` where the **author is the last parenthetical** and the title is everything before it; line 2 identifies the type (`Your Highlight` / `Your Note` / `Your Bookmark`), optional `page N`, `Location A-B` or `Location A`, and the `Added on …` date (parse to ISO; if unparseable keep `rawDate`, `addedAt = null`); the body is everything after the blank line, trimmed, newlines preserved. Bodies containing "clipping limit" are counted and dropped. Empty bodies are counted and dropped. Anything unrecognized is retained raw in `skipped.unrecognized` — the parser must never throw on malformed input.

`id` = 64-bit FNV-1a hex of `` `${title}|${author}|${location.start}-${location.end}|${text}` `` — implement FNV-1a inline (~10 lines), no dependencies. `bookKey` = lowercased, whitespace-collapsed `title|author`.

`scripts/inspect.mjs`: `node scripts/inspect.mjs <path>` prints total entries, per-book highlight counts, notes/bookmarks/clipping-limit/unrecognized counts. The user will later run this on their real file.

**Gate 1:** `tests/parser.test.js` covers every fixture case; tests were shown failing first, then passing; `node --test` output pasted; `inspect.mjs` output on the fixture pasted and sane.

## Phase 2 — Data and logic layer (TDD)

- `public/js/dedupe.js` — `merge(existing, incoming) → { added, ignoredExact, mergedFamilies, report }`. Exact `id` match → skip. **Duplicate family:** same `bookKey`, overlapping location ranges, and (after whitespace normalization) one text contains the other or character overlap ≥ 0.9 → keep the entry with the longest text (tie: latest `addedAt`); the survivor inherits `favorite`/`hidden` if any family member had them. Report shape drives the import summary: `{ newCount, mergedCount, clippingLimitCount, perBook: [{title, added}] }`.
- `public/js/cycle.js` — persisted shuffle: Fisher–Yates over the eligible pool (current filter, not hidden), stored `{order, cursor}`; `next()` advances; rebuild on filter change or import (preserve unseen-first where possible); on exhaustion reshuffle without repeating the immediately previous id. Pure functions; storage injected.
- `public/js/db.js` — IndexedDB database `commonplace` v1: store `highlights` (keyPath `id`, indexes `bookKey`, `hidden`), store `kv` for prefs/cycle/tombstones. Thin promise wrapper, short transactions, all logic outside this file.
- `public/js/backup.js` — export/import a versioned envelope `{ app: "commonplace", version: 1, exportedAt, highlights, kv }`; import validates version and round-trips losslessly.

**Gate 2:** unit tests green for dedupe (each rule), cycle (full coverage before repeat; no immediate repeat), backup round-trip; **idempotency test:** parsing + merging the fixture twice yields `newCount === 0` the second time. Evidence pasted.

## Phase 3 — Design tokens (two-pass, before any UI code)

Write `DESIGN.md` first. The brief, from the PRD: a well-set page — book paper, ink, e-ink, and the highlighter in your hand. Warm, quiet, hand-made in spirit; the opposite of generic app chrome.

**Pass 1 — propose:** 4–6 named hex values per theme (light: paper + ink; dark: warm charcoal, never pure black); type roles — **Literata** for quote text (download latin woff2 from the Google Fonts GitHub repo, self-host in `public/fonts/`, note the OFL license in README; it is the serif designed for e-book reading) and the system UI stack (`-apple-system, …`) for all chrome (zero bytes, native on the target platform); a spacing scale; the three type tiers (≤140 chars large, 141–400 medium, >400 body-size and truncated at ~380 chars with a fade and a "More" control); and the **signature**: a translucent highlighter-yellow swipe that sweeps once across a newly arrived quote, ≤400 ms, CSS-only, disabled under `prefers-reduced-motion`. The same yellow is the accent for the favorite star and selection states — and nothing else.

**Pass 2 — critique before building:** check every token against stock "AI app" defaults and revise anything generic. Explicitly banned: the cream `#F4F1EA` + terracotta pairing, and near-black + acid-green. Compute and record WCAG AA contrast ratios for body text in both themes in `DESIGN.md`.

**Gate 3:** `DESIGN.md` committed with both passes visible; fonts present locally and referenced via `@font-face` with `font-display: swap`; contrast ratios pass AA.

## Phase 4 — UI

Single-page app, hash routing (`#/`, `#/library`, `#/book/:key`, `#/import`, `#/settings`), built exactly to `DESIGN.md`.

- **Quote screen (`#/`):** one quote centered, generously set; `title — author` anchored at the bottom; tap anywhere (except interactive elements) or swipe left → next via the cycle; type tiers and truncate/More per DESIGN.md; a quiet action row: copy, share (`navigator.share`, clipboard fallback), favorite star, hide. Hide asks nothing, shows a brief undo toast.
- **Filter:** bottom sheet listing All, Favorites, and each book with highlight counts; multi-toggle; persisted; cycle rebuilds on change.
- **Library (`#/library`):** book list with counts → book detail in reading order (by `location.start`); a search box filtering all highlight text, case- and diacritic-insensitive, client-side.
- **Import (`#/import`):** file input (`accept=".txt"`), drag-and-drop on desktop, and a paste-text fallback `<textarea>`. On import, show the report exactly like: `+38 new · 6 merged · 3 clipping-limit skipped`, then per-book added counts. After a successful import, nudge a backup export.
- **Settings:** theme (auto/light/dark), export backup / restore backup, storage usage via `navigator.storage.estimate()`, short about text.
- **Onboarding (first run):** three steps. Step 1 detects `matchMedia('(display-mode: standalone)')`. In a browser tab, show Add to Home Screen instructions (with the share-icon glyph) and explain why: **the installed app has separate storage on iOS** — importing in the tab strands the data. In standalone, proceed. Importing from a browser tab is soft-warned, not blocked.
- Empty states give direction, not mood ("No highlights yet — import your My Clippings.txt").
- Accessibility floor: visible focus, aria-labels on icon buttons, ≥44 px touch targets, reduced-motion respected.
- Add `window.__seedForTests(json)` gated to `localhost`/`127.0.0.1` only, so smoke tests can inject fixture data.

**Gate 4:** serve `public/` locally (`python3 -m http.server -d public 8080`). If Playwright is available via `npx`, run a smoke script at 390×844: seed fixture data, assert a quote renders, advance twice, toggle a filter, run a search, screenshot light and dark to `screenshots/` and review them yourself against DESIGN.md, noting and fixing anything that reads as generic. If Playwright is unavailable, complete a written manual checklist covering the same steps. Evidence pasted either way. Commit.

## Phase 5 — PWA and iOS integration

- `manifest.webmanifest`: name/short_name Commonplace, `display: standalone`, theme/background colors from DESIGN.md, icons 192/512 plus a maskable variant.
- **Icon:** author an SVG master — paper-tone rounded square, a bold Literata "C", one confident highlighter-yellow stroke through it. Generate 180 (apple-touch-icon), 192, 512, maskable PNGs with whatever CLI is available (`rsvg-convert`, ImageMagick, or `npx` sharp-cli — dev-only exemption); commit the PNGs.
- `index.html` head: `viewport-fit=cover`; `apple-touch-icon`; `apple-mobile-web-app-capable` and status-bar-style meta; per-scheme `theme-color`.
- CSS: `100dvh` (not `100vh`), `env(safe-area-inset-*)` padding, `touch-action: manipulation` on tap targets, `-webkit-tap-highlight-color: transparent`.
- `sw.js`: versioned cache name (`commonplace-v1`), precache the full app shell including fonts and icons, cache-first fetch for same-origin, old-cache cleanup on activate, update flow: detect `registration.waiting`, show a "Update ready — Reload" toast that posts `SKIP_WAITING`.
- Request `navigator.storage.persist()` after first successful import; surface the result in Settings.

**Gate 5:** the precache list matches every file in `public/` (script-verified, evidence pasted); with Playwright, load once, go offline (`context.setOffline(true)`), reload, assert the app still renders — otherwise verify the cache contents and document the manual offline check for the user; `npx lighthouse` installability audit if available. Commit.

## Phase 6 — Adversarial review, README, deploy

1. **Fresh-context review:** use a subagent (or `/code-review`) that reads only the PRD, this file, and the final code — not your reasoning. Instruction: report gaps in correctness or unmet requirements only; ignore style preferences and hypothetical edge cases outside the spec. Fix real findings, re-run the full test suite, paste output.
2. **README.md** for the user: run locally, the update-highlights ritual (Kindle → Finder → AirDrop → Import in the installed app), backup habit, how the app updates after a redeploy, and deploy steps.
3. **Deploy.** Ask the user to choose: (a) push to a GitHub repo connected to Cloudflare Pages (framework preset: none, build command: none, output directory: `public`), or (b) `npx wrangler pages deploy public`. Both require the user's authentication — **pause and hand control over when credentials are needed.** Never fabricate or guess a URL; confirm the live URL only from actual command output or the user.
4. **Handoff message:** the URL; install steps (Safari → Share → Add to Home Screen → open from the icon); then import inside the installed app; then export a backup.

**Gate 6 / Definition of done:** every `PROGRESS.md` item checked with evidence; all tests green in one final `node --test` run (output pasted); `inspect.mjs` works on the fixture; zero runtime dependencies confirmed (no `node_modules` referenced by `public/`, no external URLs in shipped code — grep evidence); onboarding enforces install-first; import is idempotent; backup round-trips; offline works; deployed and confirmed by the user; final commit and, if using git deploy, pushed.

---

## Appendix A — iOS Safari gotchas (respect all of these)

1. **Installed PWAs have storage separate from the Safari tab.** This is why onboarding is install-first. Data imported in a tab does not appear in the installed app.
2. Safari may evict site data for *non-installed* web apps unused ~7 days; installed home-screen apps are exempt. Installation plus `storage.persist()` plus backup exports are the defense in depth.
3. No `beforeinstallprompt` on iOS — installation is manual, so the onboarding must show the actual steps.
4. `100vh` overshoots behind toolbars; use `100dvh` and safe-area insets (`viewport-fit=cover`).
5. Double-tap zoom will fight tap-to-advance; `touch-action: manipulation` on the tappable surface prevents it.
6. No reliable hover; all affordances must read at rest.
7. `navigator.share` exists in standalone mode; still provide a clipboard fallback.
8. Keep IndexedDB transactions short; do not hold them across `await`s of non-IDB work (Safari aborts them).

## Appendix B — My Clippings.txt format

Entries are appended chronologically and separated by a line of ten `=` characters. Canonical entry:

```
The Almanack of Naval Ravikant (Eric Jorgenson)
- Your Highlight on page 51 | Location 649-651 | Added on Tuesday, March 4, 2025 11:12:45 PM

Desire is a contract that you make with yourself to be unhappy until you get what you want.
==========
```

Variants to handle: no `page` segment; single location (`Location 208`); `Your Note` and `Your Bookmark` types; multi-line bodies; titles with internal parentheses (author is always the **last** parenthetical); CRLF endings; a BOM on the first line; clipping-limit bodies; deleted highlights persist in the file (deletion on-device never removes entries — in-app hide is therefore a flag in the app's own storage that must survive re-imports); edited highlights append a new overlapping entry while the old one remains (the dedupe family rule in Phase 2 exists for exactly this).
