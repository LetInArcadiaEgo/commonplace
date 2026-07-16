# Commonplace

Private zero-dependency PWA that resurfaces Kindle highlights. iOS Safari as
an installed home-screen app (390×844) is the primary target.

## Source of truth
- `commonplace-prd.md` — product scope and behavior
- `build-prompt.md` — build phases and gates (wins where more specific);
  Appendix A lists iOS Safari gotchas — respect all of them
- `PROGRESS.md` — gate checklist + decisions log; keep current, resume from it
- `DESIGN.md` — locked design tokens; UI is built exactly to this

## Commands
- Run tests: `node --test`
- Serve locally: `python3 -m http.server -d public 8080`
- Inspect a clippings file: `node scripts/inspect.mjs <path>`

## Constraints (non-negotiable)
- Zero runtime dependencies, zero build step. Shipped code is plain HTML/CSS/JS
  ES modules in `public/` only. No CDN or external requests at runtime.
- Dev-only tooling allowed (node --test, npx playwright, icon CLIs) but must
  never leak into `public/`.
- All data in IndexedDB on-device; no analytics, no accounts, no backend.
- Node ≥ 20 for tests/scripts (node:test and crypto built-ins only).
- Test-first for pure logic (parser, dedupe, cycle, backup).
- Commit at every gate: `phase N: <summary>`. Evidence pasted, never asserted.
- Stop and ask before: adding any runtime dependency, deviating from PRD or
  build prompt, or anything needing credentials (deploy).
