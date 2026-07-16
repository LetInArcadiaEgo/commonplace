import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseClippings } from '../public/js/parser.js';

const fixturePath = fileURLToPath(
  new URL('../fixtures/MyClippings.sample.txt', import.meta.url)
);
const fixture = readFileSync(fixturePath, 'utf8');

const byBook = (result, title) =>
  result.highlights.filter((h) => h.title === title);

test('fixture: overall counts (7 highlights, 1 note, 1/1/1 skipped, 0 unrecognized)', () => {
  const r = parseClippings(fixture);
  assert.equal(r.highlights.length, 7);
  assert.equal(r.notes.length, 1);
  assert.equal(r.skipped.bookmarks, 1);
  assert.equal(r.skipped.clippingLimit, 1);
  assert.equal(r.skipped.empty, 1);
  assert.deepEqual(r.skipped.unrecognized, []);
});

test('BOM is stripped: first entry title is clean', () => {
  const r = parseClippings(fixture);
  assert.equal(r.highlights[0].title, 'The Almanack of Naval Ravikant');
  assert.ok(!r.highlights[0].title.includes('﻿'));
});

test('author is the LAST parenthetical; internal parens stay in the title', () => {
  const r = parseClippings(fixture);
  const ghalib = byBook(r, 'Ghalib: Selected Poems (Annotated)');
  assert.equal(ghalib.length, 1);
  assert.equal(ghalib[0].author, 'Frances W. Pritchett');
});

test('author in Last, First form is preserved verbatim', () => {
  const r = parseClippings(fixture);
  const wp = byBook(r, 'War and Peace');
  assert.equal(wp.length, 2);
  assert.equal(wp[0].author, 'Tolstoy, Leo');
});

test('page parsed when present, null when absent', () => {
  const r = parseClippings(fixture);
  assert.equal(r.highlights[0].page, 51);
  const wp = byBook(r, 'War and Peace');
  assert.equal(wp[0].page, null);
});

test('location: range A-B and single A (start === end)', () => {
  const r = parseClippings(fixture);
  assert.deepEqual(r.highlights[0].location, { start: 649, end: 651 });
  const med = byBook(r, 'Meditations');
  assert.deepEqual(med[0].location, { start: 320, end: 320 });
});

test('date parses to naive ISO; rawDate always kept', () => {
  const r = parseClippings(fixture);
  const h = r.highlights[0];
  assert.equal(h.addedAt, '2025-03-04T23:12:45');
  assert.equal(h.rawDate, 'Tuesday, March 4, 2025 11:12:45 PM');
});

test('morning time and 12-hour edges convert correctly', () => {
  const mk = (d) =>
    `B (A)\r\n- Your Highlight on Location 1-2 | Added on ${d}\r\n\r\nx\r\n==========\r\n`;
  assert.equal(
    parseClippings(mk('Wednesday, April 16, 2025 8:05:33 AM')).highlights[0].addedAt,
    '2025-04-16T08:05:33'
  );
  assert.equal(
    parseClippings(mk('Monday, January 6, 2025 12:00:01 AM')).highlights[0].addedAt,
    '2025-01-06T00:00:01'
  );
  assert.equal(
    parseClippings(mk('Monday, January 6, 2025 12:30:00 PM')).highlights[0].addedAt,
    '2025-01-06T12:30:00'
  );
});

test('unparseable date: addedAt null, rawDate retained', () => {
  const raw =
    'B (A)\r\n- Your Highlight on Location 1-2 | Added on 4 März 2025 23:12\r\n\r\nx\r\n==========\r\n';
  const r = parseClippings(raw);
  assert.equal(r.highlights[0].addedAt, null);
  assert.equal(r.highlights[0].rawDate, '4 März 2025 23:12');
});

test('multi-line body preserves interior newlines, trims outer whitespace', () => {
  const r = parseClippings(fixture);
  const ghalib = byBook(r, 'Ghalib: Selected Poems (Annotated)')[0];
  assert.equal(
    ghalib.text,
    'A thousand desires such as these, that each desire takes a lifetime —\nmany of my longings were fulfilled, yet still too few.'
  );
});

test('notes are parsed into notes[] with the same shape as highlights', () => {
  const r = parseClippings(fixture);
  const n = r.notes[0];
  assert.equal(n.text, 'Compare with Taleb on optionality.');
  assert.equal(n.title, 'The Almanack of Naval Ravikant');
  assert.deepEqual(n.location, { start: 782, end: 782 });
  assert.match(n.id, /^[0-9a-f]{16}$/);
  assert.equal(typeof n.bookKey, 'string');
});

test('clipping-limit bodies are counted and dropped, never in highlights', () => {
  const r = parseClippings(fixture);
  assert.equal(r.skipped.clippingLimit, 1);
  assert.ok(
    r.highlights.every((h) => !h.text.includes('clipping limit')),
    'no clipping-limit text leaked into highlights'
  );
});

test('unrecognized entries are retained raw and never crash the parse', () => {
  const raw =
    'utter nonsense that is not an entry\r\nstill nonsense\r\n==========\r\n' +
    'B (A)\r\n- Your Highlight on Location 5-6 | Added on Tuesday, March 4, 2025 11:12:45 PM\r\n\r\nreal one\r\n==========\r\n';
  const r = parseClippings(raw);
  assert.equal(r.highlights.length, 1);
  assert.equal(r.skipped.unrecognized.length, 1);
  assert.match(r.skipped.unrecognized[0], /utter nonsense/);
});

test('never throws: empty string, whitespace, and garbage inputs', () => {
  for (const input of ['', '   \r\n  ', '==========', 'no separators at all']) {
    assert.doesNotThrow(() => parseClippings(input));
  }
  const r = parseClippings('');
  assert.deepEqual(r.highlights, []);
  assert.deepEqual(r.notes, []);
});

test('LF-only input parses identically to CRLF', () => {
  const crlf =
    'B (A)\r\n- Your Highlight on Location 1-2 | Added on Tuesday, March 4, 2025 11:12:45 PM\r\n\r\nsame text\r\n==========\r\n';
  const lf = crlf.replaceAll('\r\n', '\n');
  const a = parseClippings(crlf).highlights[0];
  const b = parseClippings(lf).highlights[0];
  assert.deepEqual(a, b);
});

test('id: 16-hex FNV-1a, deterministic, text-sensitive; exact duplicates collide', () => {
  const r = parseClippings(fixture);
  for (const h of r.highlights) assert.match(h.id, /^[0-9a-f]{16}$/);
  const med = byBook(r, 'Meditations');
  assert.equal(med.length, 2, 'exact duplicate is parsed as two entries');
  assert.equal(med[0].id, med[1].id, 'identical entries share an id');
  const wp = byBook(r, 'War and Peace');
  assert.notEqual(wp[0].id, wp[1].id, 'different text yields a different id');
  assert.deepEqual(parseClippings(fixture).highlights.map((h) => h.id),
    r.highlights.map((h) => h.id), 'ids are deterministic across parses');
});

test('bookKey: lowercased, whitespace-collapsed title|author', () => {
  const r = parseClippings(fixture);
  const wp = byBook(r, 'War and Peace')[0];
  assert.equal(wp.bookKey, 'war and peace|tolstoy, leo');
  const messy = parseClippings(
    'The  Big\t Book   (Some  Author)\r\n- Your Highlight on Location 1-2 | Added on Tuesday, March 4, 2025 11:12:45 PM\r\n\r\nx\r\n==========\r\n'
  );
  assert.equal(messy.highlights[0].bookKey, 'the big book|some author');
});

test('missing author parenthetical: title kept whole, author empty, still parsed', () => {
  const r = parseClippings(
    'Standalone Title\r\n- Your Highlight on Location 9-10 | Added on Tuesday, March 4, 2025 11:12:45 PM\r\n\r\nbody\r\n==========\r\n'
  );
  assert.equal(r.highlights.length, 1);
  assert.equal(r.highlights[0].title, 'Standalone Title');
  assert.equal(r.highlights[0].author, '');
});

test('regression: equals-underline inside a body does not split the entry', () => {
  const raw =
    'B (A)\r\n- Your Highlight on Location 1-4 | Added on Tuesday, March 4, 2025 11:12:45 PM\r\n\r\nChapter One\r\n====\r\nThe opening passage continues.\r\n==========\r\n';
  const r = parseClippings(raw);
  assert.equal(r.highlights.length, 1);
  assert.equal(
    r.highlights[0].text,
    'Chapter One\n====\nThe opening passage continues.'
  );
  assert.deepEqual(r.skipped.unrecognized, []);
});
