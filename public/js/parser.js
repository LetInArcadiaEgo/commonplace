// Parser for Kindle's My Clippings.txt. Pure and environment-agnostic:
// string in, structured result out. Must never throw on malformed input —
// unrecognized entries are retained raw in skipped.unrecognized instead.

const encoder = new TextEncoder();

// 64-bit FNV-1a over the UTF-8 bytes, as a 16-char lowercase hex string.
function fnv1a64(str) {
  let hash = 0xcbf29ce484222325n;
  for (const byte of encoder.encode(str)) {
    hash ^= BigInt(byte);
    hash = (hash * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return hash.toString(16).padStart(16, '0');
}

const MONTHS = {
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
  july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
};

// "Tuesday, March 4, 2025 11:12:45 PM" → "2025-03-04T23:12:45" (naive local
// time — no zone math, so the value is stable on any device). Null if the
// string doesn't match the English Kindle format.
function toIso(rawDate) {
  const m = rawDate.match(
    /([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})\s*(AM|PM)?/i
  );
  if (!m) return null;
  const month = MONTHS[m[1].toLowerCase()];
  if (!month) return null;
  const day = Number(m[2]);
  let hour = Number(m[4]);
  const meridiem = m[7] ? m[7].toUpperCase() : null;
  if (meridiem === 'PM' && hour !== 12) hour += 12;
  if (meridiem === 'AM' && hour === 12) hour = 0;
  if (day < 1 || day > 31 || hour > 23 || Number(m[5]) > 59 || Number(m[6]) > 59) {
    return null;
  }
  const p = (n) => String(n).padStart(2, '0');
  return `${m[3]}-${p(month)}-${p(day)}T${p(hour)}:${m[5]}:${m[6]}`;
}

// Line 1 is "Title (Author)". The author is the LAST parenthetical — titles
// may contain their own, e.g. "Ghalib: Selected Poems (Annotated) (Pritchett)".
function splitTitleAuthor(line) {
  const m = line.match(/^(.*)\(([^()]*)\)\s*$/);
  if (!m) return { title: line.trim(), author: '' };
  return { title: m[1].trim(), author: m[2].trim() };
}

const collapse = (s) => s.toLowerCase().trim().replace(/\s+/g, ' ');

export function parseClippings(rawText) {
  const result = {
    highlights: [],
    notes: [],
    skipped: { bookmarks: 0, clippingLimit: 0, empty: 0, unrecognized: [] },
  };
  if (typeof rawText !== 'string' || rawText === '') return result;

  const normalized = rawText.replace(/^﻿/, '').replace(/\r\n?/g, '\n');

  // The separator is a line of exactly ten '=' (Appendix B) — matching any
  // '='-run would split multi-line bodies containing heading underlines.
  for (const chunk of normalized.split(/^={10}\s*$/m)) {
    const lines = chunk.split('\n');
    while (lines.length && lines[0].trim() === '') lines.shift();
    if (!lines.length) continue;

    const titleLine = lines[0].trim();
    const metaLine = (lines[1] || '').trim();
    const typeMatch = metaLine.match(/^-\s*Your\s+(Highlight|Note|Bookmark)\b/i);
    const locMatch = metaLine.match(/\bLocation\s+(\d+)(?:-(\d+))?/i);
    if (!titleLine || !typeMatch || !locMatch) {
      if (chunk.trim() !== '') result.skipped.unrecognized.push(chunk.trim());
      continue;
    }

    const type = typeMatch[1].toLowerCase();
    if (type === 'bookmark') {
      result.skipped.bookmarks += 1;
      continue;
    }

    const text = lines.slice(2).join('\n').trim();
    if (text.toLowerCase().includes('clipping limit')) {
      result.skipped.clippingLimit += 1;
      continue;
    }
    if (text === '') {
      result.skipped.empty += 1;
      continue;
    }

    const { title, author } = splitTitleAuthor(titleLine);
    const pageMatch = metaLine.match(/\bpage\s+(\d+)/i);
    const dateMatch = metaLine.match(/\bAdded on\s+(.+)$/i);
    const rawDate = dateMatch ? dateMatch[1].trim() : null;
    const location = {
      start: Number(locMatch[1]),
      end: Number(locMatch[2] || locMatch[1]),
    };

    const entry = {
      id: fnv1a64(`${title}|${author}|${location.start}-${location.end}|${text}`),
      title,
      author,
      bookKey: collapse(`${title}|${author}`),
      text,
      location,
      page: pageMatch ? Number(pageMatch[1]) : null,
      addedAt: rawDate ? toIso(rawDate) : null,
      rawDate,
    };
    (type === 'note' ? result.notes : result.highlights).push(entry);
  }

  return result;
}
