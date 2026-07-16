# DESIGN.md — Commonplace

**Brief (from the PRD):** a well-set page — book paper, ink, e-ink, and the
highlighter in your hand. Warm, quiet, hand-made in spirit; the opposite of
generic app chrome. One signature motion moment; everything else stays still.

This file was produced in two passes: a proposal, then an explicit critique
against stock "AI app" defaults. Both passes are preserved below. The tokens
in **Final tokens** are the buildable truth; the UI is built exactly to them.

---

## Pass 1 — Proposal

### Palette, light ("paper")

| token | hex | intent |
|---|---|---|
| `--paper` | `#F6F2EA` | unbleached book paper |
| `--paper-raised` | `#FBF8F1` | sheets, cards — a fresh leaf laid on the page |
| `--ink` | `#262119` | iron-gall ink, warm near-black |
| `--ink-muted` | `#78705F` | printed folio numbers, captions, chrome |
| `--rule` | `#DBD3C3` | hairlines, like a faint printed rule |
| `--highlighter` | `#F2D64B` | the marker itself; used translucent |

### Palette, dark ("e-ink at night")

| token | hex | intent |
|---|---|---|
| `--paper` | `#211D17` | warm charcoal, never pure black |
| `--paper-raised` | `#2B2620` | raised sheets |
| `--ink` | `#E9E3D3` | warm off-white, low-glare |
| `--ink-muted` | `#948B79` | secondary text |
| `--rule` | `#3C362B` | hairlines |
| `--highlighter` | `#E5C93F` | slightly desaturated so it doesn't glow |

### Type roles

- **Quote text: Literata** — variable latin woff2 (`opsz 7–72, wght 200–900`),
  regular + italic, self-hosted from the Literata project (OFL; see README).
  Optical sizing on (`font-optical-sizing: auto`) so short quotes set like
  display type and long ones like book text.
- **Attribution** (`title — author`): Literata italic, muted ink.
- **All chrome** (buttons, sheets, labels, settings): the system UI stack —
  `-apple-system, BlinkMacSystemFont, system-ui, "Segoe UI", sans-serif`.
  Zero bytes, native on the target platform, and keeps the serif special.

### Type tiers (quote length → setting)

| tier | chars | size / line-height |
|---|---|---|
| L | ≤ 140 | 30px / 1.32 |
| M | 141–400 | 22px / 1.45 |
| S | > 400 | 17px / 1.6, truncated at ~380 chars with a bottom fade and a quiet "More" control that expands in place |

Chrome sizes: 15px primary UI text, 13px labels/captions.

### Spacing scale

`--s1..--s7` = 4, 8, 12, 16, 24, 36, 56 px. The top steps (24→36→56) widen
faster than the usual 32/48/64 so screens keep book-margin generosity.

### The signature — highlighter swipe

A translucent band of `--highlighter` sweeps once, left→right, across the
first line of a newly arrived quote, as if being marked in real time.

- CSS-only: an overlay element, `transform: scaleX(0→1)`, origin left, a
  slight `skewX(-8deg)` so it reads as a hand stroke, soft-rounded ends.
- 260ms sweep + 140ms fade-out = 400ms total, `cubic-bezier(0.33, 0, 0.2, 1)`.
- Light theme: 32% opacity with `mix-blend-mode: multiply` (true marker-on-
  paper). Dark theme: 20% opacity, normal blending (multiply dies on dark).
- Fully disabled under `prefers-reduced-motion: reduce` (no swap animation
  at all — the quote simply changes).
- The same yellow appears **only** as: this swipe, the favorite star's fill,
  and selection states in the filter sheet. Nowhere else.

### Shape, focus, touch

- Radii: 6px controls, 10px cards, 16px bottom-sheet top corners.
- Focus: 2px solid `--ink` ring, 2px offset — quiet, obvious, and higher
  contrast than any tinted ring. (Yellow is reserved; see above.)
- Touch targets ≥ 44px; `touch-action: manipulation` on tappable surfaces.

---

## Pass 2 — Critique against stock defaults, and revisions

Checked every token against the banned pairs (`#F4F1EA` cream + terracotta;
near-black + acid-green) and the broader "AI app" look (pure white/gray-950,
Inter/geometric sans, indigo-violet accent, uniform 8px grid, glowing focus
rings).

1. **`--paper #F6F2EA` is one hex digit away from the banned cream** — a
   lookalike even with no terracotta in sight. **Revised → `#F3EFE6`**:
   deeper and yellower, closer to actual bookblock paper than to "warm
   minimal SaaS beige". Measured: ink on it still 13.93:1.
2. **Light `--ink-muted #78705F` fails AA** — 4.27:1 < 4.5:1 for the
   13–15px chrome it sets. **Revised → `#6B6355`** (5.17:1).
3. **Dark `--ink-muted #948B79` passes but thin** (4.97:1) for whole
   paragraphs of settings text at night. **Revised → `#A39A87`** (6.01:1).
4. **Accent discipline check:** no indigo, no violet, no green anywhere; the
   only saturated hue in the system is the highlighter yellow, and it never
   carries text. Favorite star fill, selection tint, swipe — nothing else. ✓
5. **Dark palette is warm, not gray-950:** `#211D17` has a visible brown
   cast (R>G>B throughout), unlike the neutral `#0A0A0A`/`#111827` defaults.
   Never pure black. ✓
6. **Type check:** quote face is a bookish serif with optical sizing, not
   Inter/Geist; chrome is the native stack, not a webfont. The app should
   read as "typeset page with native furniture". ✓
7. **Spacing:** kept the non-uniform top steps (24/36/56) over the stock
   32/48/64 — the point is page margins, not dashboard density. ✓
8. **Focus rings:** ink, not brand-yellow glow — yellow-on-paper is ~1.6:1
   and would violate both contrast and the accent rule. ✓

## Final tokens

Light: `--paper #F3EFE6 · --paper-raised #FBF8F1 · --ink #262119 ·
--ink-muted #6B6355 · --rule #DBD3C3 · --highlighter #F2D64B`

Dark: `--paper #211D17 · --paper-raised #2B2620 · --ink #E9E3D3 ·
--ink-muted #A39A87 · --rule #3C362B · --highlighter #E5C93F`

Everything else in Pass 1 stands as proposed. `theme-color`: light `#F3EFE6`,
dark `#211D17`.

## Measured contrast (WCAG 2.x, computed by script)

| pair | ratio | requirement | verdict |
|---|---|---|---|
| light: ink `#262119` / paper `#F3EFE6` | 13.93:1 | 4.5 (AA body) | PASS |
| light: muted `#6B6355` / paper `#F3EFE6` | 5.17:1 | 4.5 | PASS |
| light: ink / raised `#FBF8F1` | 15.07:1 | 4.5 | PASS |
| light: muted / raised `#FBF8F1` | 5.59:1 | 4.5 | PASS |
| dark: ink `#E9E3D3` / paper `#211D17` | 13.09:1 | 4.5 | PASS |
| dark: muted `#A39A87` / paper `#211D17` | 6.01:1 | 4.5 | PASS |
| dark: ink / raised `#2B2620` | 11.70:1 | 4.5 | PASS |
| dark: muted / raised `#2B2620` | 5.37:1 | 4.5 | PASS |

Focus rings use `--ink`, so their ratios equal the ink/paper rows (≥13:1).
Quote text at tiers L/M is "large text" (3:1 floor) but is held to the same
4.5+ standard anyway.
