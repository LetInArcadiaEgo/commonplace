# Commonplace — PRD v0.1

**Working title.** A commonplace book is the centuries-old practice of copying memorable passages from your reading into a personal volume — Locke and Jefferson both kept one. That is precisely this product, so the name is on the table. Alternates: *Marginalia*, *Clippings*.

**One-liner.** A private, installable web app that resurfaces your Kindle highlights as random quotes on your iPhone — the daily-review experience Amazon removed, minus the flashcard busywork.

---

## 1. Problem

Chef highlights heavily while reading on a physical Kindle specifically to not lose the good parts of books. Those highlights are then trapped: the Kindle app's flashcard/review feature was removed, and there is no pleasant way to encounter old highlights serendipitously. The goal is re-encounter, not study — open the app, get a great quote, tap for another.

## 2. Goals and non-goals

**Goals:** frictionless random resurfacing of highlights on the phone; filter by book or view all; a genuinely beautiful reading-first UI; fully offline after import; zero cost to run; highlights never leave Chef's devices.

**Non-goals (v1):** flashcards or spaced repetition; accounts, cloud sync, or any backend; social/sharing feeds; Amazon notebook scraping (unnecessary — all highlighting happens on the physical device); App Store distribution; Android-specific work (the PWA will happen to work there anyway).

## 3. Core loop

Open app → one quote fills the screen, book title and author beneath it → tap or swipe for the next → optionally narrow to specific books. Sessions are 30 seconds or 10 minutes; both should feel complete.

## 4. Data source: My Clippings.txt

Every highlight made on the physical Kindle is appended to a plain-text log at `documents/My Clippings.txt` on the device, regardless of internet connectivity or where the book came from (Amazon, library, sideloaded). Entry format:

```
The Almanack of Naval Ravikant (Eric Jorgenson)
- Your Highlight on page 51 | Location 649-651 | Added on Tuesday, March 4, 2025 11:12:45 PM

Desire is a contract that you make with yourself to be unhappy until you get what you want.
==========
```

**Parsing rules:**

- Entries split on `==========`. First line is `Title (Author)`; author is the *last* parenthetical (titles can contain their own parentheses). File may open with a UTF-8 BOM.
- Keep entries of type `Highlight`. `Bookmark` entries are discarded. `Note` entries (typed annotations) are parsed but unused in v1 — open question #3.
- **Duplicates:** editing or extending a highlight on-device appends a *new* entry; the old one remains. Rule: same book + overlapping location ranges + substantial text overlap → keep the longest/latest, drop the rest.
- **Clipping limit:** publishers can cap how much of a DRM'd book is exportable; past the cap, entries read "You have reached the clipping limit for this item." These are skipped and *counted*, and the import summary reports them — a heavy highlighter deserves to know when Amazon ate their notes.
- Unrecognized entry shapes are logged and skipped, never crash the import. (Locale-variant Kindles format these lines differently; Chef's is English, so this is belt-and-suspenders.)
- Deleting a highlight on the Kindle does **not** remove it from the file — nothing is ever lost, but in-app "hide" must be its own flag that survives re-imports.

## 5. Import and sync architecture — decided

**Flow:** finish a book → connect Kindle to Mac (pre-2024 model, mounts directly in Finder) → AirDrop `My Clippings.txt` to iPhone → open Commonplace → Import → pick the file. Done in about a minute, roughly monthly.

**Why this shape:** viewing is daily, importing is rare, so the architecture optimizes viewing (instant, offline, on-device) and tolerates minor import friction. All data lives in the phone's IndexedDB. There is no server, nothing to authenticate, nothing to pay for, nothing to break, and nothing exposed on a public URL.

Re-import is idempotent: the file is an append-only log, so every import re-parses the whole thing and merges by stable ID (hash of book + location + text). Existing highlights keep their favorite/hidden flags; only genuinely new entries are added. The import screen reports a diff: "*+38 new highlights across 2 books · 6 duplicates merged · 3 clipping-limit entries skipped.*"

**Alternatives considered and rejected:** hosting a `highlights.json` on Cloudflare Pages (a deploy per import, plus either public data or auth machinery); a paid service like Readwise (subscription, not ours, generic UI); native Swift app ($99/yr developer account and Xcode ceremony for no v1 benefit).

**Possible shortcut to test:** if the iPhone is USB-C, an older Kindle presenting as USB mass storage *may* mount directly in the iOS Files app — Kindle-to-phone with no Mac at all. Unverified; worth a two-minute experiment (open question #4).

## 6. Features — v1

**Quote screen.** One quote, generously set, screen-centered. Book title and author anchored at the bottom. Tap anywhere or swipe left → next quote. Type size auto-scales in three tiers by quote length; genuinely long passages truncate with a soft fade and a "more" affordance that expands in place.

**Shuffle that respects the collection.** Not naive random: a persisted shuffled cycle over the eligible pool, so every highlight appears once before anything repeats. Cycle rebuilds when the filter changes or new highlights arrive; on exhaustion it reshuffles (never repeating the immediately previous quote).

**Filters.** Default is All. A bottom sheet lists books with highlight counts; toggle any subset. Selection persists between sessions.

**Library.** Book list → tap a book → all its highlights in reading order. A simple search box filters across all highlight text — client-side, instant.

**Quote actions.** Copy, native iOS share sheet, favorite (star), hide. A Favorites filter sits alongside the book filter. (Favorites/hide are cheap; confirm they earn v1 — open question #2.)

**Offline and install.** Full PWA: manifest, icons, standalone display, service-worker-cached app shell and fonts. First-run onboarding walks through Add to Home Screen — this is *required*, not cosmetic (see Risks).

**Backup.** One-tap export of everything (highlights + flags + preferences) to a JSON file; matching restore. The app nudges an export after each import.

## 7. Design direction

The app should feel like a well-set page, drawing from the actual material world of the subject — book paper, ink, e-ink, and the marker in your hand — rather than generic app chrome. Quote text set in **Literata**, the open-source serif designed specifically for e-book reading (fitting lineage, freely self-hostable for offline). Ink-dark text on paper white; dark mode is warm charcoal, like e-ink at night, never pure black.

**The signature:** the accent color is highlighter yellow — muted, translucent, drawn from the physical act this app celebrates. It appears as the favorite star, selection states, and one deliberate motion moment: a new quote arrives with a soft highlighter-swipe across the text, as if being marked in real time. Subtle, fast, and disabled under reduced-motion. Everything else stays quiet.

This restraint is consistent with the warm, hand-made sensibility of Chef's other creative work. Final tokens (exact palette, utility typeface, spacing scale) get locked during the prototype milestone through a proper design pass, deliberately steering away from stock "AI app" palettes.

## 8. Technical spec

**Stack:** zero-build, zero-dependency vanilla PWA — `index.html`, `app.css`, `app.js`, `sw.js`, `manifest.json`, self-hosted font files. No framework, no bundler, no `node_modules` to rot. Repo deploys to Cloudflare Pages via git push (Chef's existing hosting pattern).

**Storage:** IndexedDB for highlights and books; `localStorage` for lightweight prefs; `navigator.storage.persist()` requested on install. A few thousand highlights is single-digit megabytes — trivial.

**Data model:**

```
Highlight { id, bookKey, text, location {start,end}, page?, addedAt,
            favorite, hidden }
Book      { key, title, author, count }
Prefs     { filter, theme, cycle {order[], cursor} }
```

`id` = hash(title|location|text) — stable across re-imports. `bookKey` = normalized title+author.

**Parser** is a pure function (string in, structured result + import report out), unit-tested against Chef's real file plus synthetic edge cases.

## 9. Risks

**iOS storage eviction (the real one).** Safari can purge site data for web apps unused for 7 days — but *installed* home-screen PWAs are exempt. Mitigations, in order: onboarding makes installation step one; `storage.persist()` requested; backup export nudged after every import. Worst case is a re-import from a file that still exists on the Kindle — annoying, not fatal.

**Clipping limit** silently truncating heavy highlighting of DRM'd books. Can't be fixed, only surfaced honestly in the import report.

**Amazon someday pushing MTP firmware to older Kindles** (they did this to newer models). Low probability, low impact: the fix is a free Mac utility (OpenMTP) and the flow is otherwise unchanged. Flagging as unverified speculation, not a known plan.

## 10. Milestones

**M1 — Parser (next session).** Chef supplies the real `My Clippings.txt`; build and verify the parser + dedupe against it; report collection stats (books, counts, clipping-limit casualties).

**M2 — Prototype.** Interactive UI prototype in-chat using Chef's actual quotes; lock the design through a proper two-pass design process.

**M3 — Production build.** The real vanilla PWA, repo, Cloudflare Pages deploy, install-to-home-screen verified on the phone.

**M4 — Polish.** Motion, dark mode, app icon, onboarding, backup flow.

## 11. v2 parking lot

Daily push notification with a quote (iOS supports Web Push for installed PWAs since 16.4; needs one tiny Cloudflare Worker cron — the sole feature worth breaking zero-backend purity for). Home-screen widget (Scriptable reading an exported JSON, or a native wrapper). Typed notes attached beneath their highlights. Markdown/Obsidian export. Optional cross-device sync.

## 12. Open questions

1. **Name:** Commonplace / Marginalia / Clippings / other?
2. **Favorites + hide** in v1, or cut for purity?
3. **Your typed Kindle notes** — attach under their highlights, or ignore entirely?
4. **iPhone port:** USB-C or Lightning? (Only affects the direct Kindle-to-phone shortcut.)
5. **Rough scale:** how many books' worth of highlights are on the current Kindle?
