# Commonplace

A private, installable web app that resurfaces your Kindle highlights as
random quotes on your iPhone. Zero dependencies, zero build step, fully
offline after import. All data lives in the app's own storage on the phone —
no accounts, no servers, no tracking.

## Run locally

```
python3 -m http.server -d public 8080
```

Then open http://localhost:8080. Tests: `node --test` (Node ≥ 20).
Inspect any clippings file without importing it:
`node scripts/inspect.mjs <path-to-My-Clippings.txt>`.

## First-time setup on the iPhone

1. Open the deployed URL in Safari.
2. Share button → **Add to Home Screen** → open Commonplace from its icon.
   Install first, always: the installed app has its own separate storage —
   anything imported in a browser tab won't appear inside it.
3. Import your `My Clippings.txt` inside the installed app.
4. Export a backup (Settings → Export backup).

## The update-highlights ritual (~1 minute, roughly monthly)

1. Finish a book; plug the Kindle into the Mac.
2. In Finder, copy `documents/My Clippings.txt` off the Kindle.
3. AirDrop it to the iPhone (save to Files).
4. Open Commonplace → Library → Import → pick the file.

Re-importing is always safe. The file is an append-only log; the app merges
by stable ID, collapses re-edited highlights, keeps your favorites and hidden
flags, and reports exactly what changed — including highlights lost to a
publisher's clipping limit.

## The backup habit

After each import, tap **Export backup** (the import screen nudges you).
The JSON file contains every highlight plus favorites, hidden flags, and
preferences; **Restore backup** in Settings brings it all back losslessly.
Installed home-screen apps are exempt from Safari's 7-day storage cleanup,
and the app requests persistent storage — the backup is the belt to those
suspenders.

## How the app updates after a redeploy

The service worker precaches the whole app for offline use. After a
redeploy, open the app twice: the first visit downloads the new version in
the background and shows an "Update ready — Reload" toast; tapping Reload
(or just reopening later) switches over. Bump the `CACHE` version in
`public/sw.js` whenever shipped files change.

## Deploy

The site is the `public/` directory — static files, no build.

- **Cloudflare Pages via git** (recommended): connect the repo, framework
  preset *None*, build command *(none)*, output directory `public`. Every
  push to `main` redeploys.
- **Direct upload:** `npx wrangler pages deploy public`.

## Font license

Quote text is set in [Literata](https://github.com/googlefonts/literata),
© The Literata Project Authors, self-hosted in `public/fonts/` under the
SIL Open Font License 1.1 (see `public/fonts/OFL.txt`).
