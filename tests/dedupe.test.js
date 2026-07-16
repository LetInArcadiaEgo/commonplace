import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { merge, applyMerge, mergeWrites } from '../public/js/dedupe.js';
import { parseClippings } from '../public/js/parser.js';

// Minimal entry factory mirroring the parser's output shape.
let seq = 0;
function entry(over = {}) {
  seq += 1;
  const base = {
    id: `id-${seq}`,
    title: 'Book',
    author: 'Author',
    bookKey: 'book|author',
    text: `text ${seq}`,
    location: { start: 10, end: 20 },
    page: null,
    addedAt: '2025-01-01T00:00:00',
    rawDate: 'raw',
  };
  return { ...base, ...over };
}

test('exact id already in store → ignoredExact, nothing added', () => {
  const a = entry();
  const r = merge([{ ...a, favorite: 1, hidden: 0 }], [a]);
  assert.equal(r.added.length, 0);
  assert.equal(r.ignoredExact, 1);
  assert.equal(r.mergedFamilies.length, 0);
  assert.equal(r.report.newCount, 0);
});

test('exact duplicate within one incoming batch → one added, one ignored', () => {
  const a = entry();
  const r = merge([], [a, { ...a }]);
  assert.equal(r.added.length, 1);
  assert.equal(r.ignoredExact, 1);
  assert.equal(r.report.newCount, 1);
});

test('unrelated entries are all added with flags defaulted to 0', () => {
  const r = merge([], [entry(), entry({ bookKey: 'other|x', title: 'Other' })]);
  assert.equal(r.added.length, 2);
  for (const e of r.added) {
    assert.equal(e.favorite, 0);
    assert.equal(e.hidden, 0);
  }
});

test('family: overlap + containment, incoming longer → incoming survives, existing replaced', () => {
  const short = entry({
    text: 'We can know only that we know nothing.',
    location: { start: 1523, end: 1525 },
    addedAt: '2025-05-02T21:41:07',
  });
  const long = entry({
    text: 'We can know only that we know nothing. And that is the highest degree of human wisdom.',
    location: { start: 1523, end: 1527 },
    addedAt: '2025-05-02T21:44:52',
  });
  const r = merge([{ ...short, favorite: 0, hidden: 0 }], [long]);
  assert.equal(r.added.length, 0, 'an upgrade is not a new presence');
  assert.equal(r.mergedFamilies.length, 1);
  assert.equal(r.mergedFamilies[0].survivor.id, long.id);
  assert.deepEqual(r.mergedFamilies[0].replaced.map((e) => e.id), [short.id]);
  assert.equal(r.report.newCount, 0);
  assert.equal(r.report.mergedCount, 1);
});

test('family where the existing entry is longer → existing survives', () => {
  const long = entry({
    text: 'alpha beta gamma delta epsilon zeta',
    location: { start: 5, end: 9 },
  });
  const short = entry({
    text: 'alpha beta gamma',
    location: { start: 5, end: 7 },
  });
  const r = merge([{ ...long, favorite: 0, hidden: 0 }], [short]);
  assert.equal(r.added.length, 0);
  assert.equal(r.mergedFamilies[0].survivor.id, long.id);
  assert.deepEqual(r.mergedFamilies[0].replaced.map((e) => e.id), [short.id]);
  assert.equal(r.report.mergedCount, 1);
});

test('same locations in a different book never merge', () => {
  const a = entry({ text: 'identical words here' });
  const b = entry({
    text: 'identical words here plus more',
    bookKey: 'elsewhere|y',
    title: 'Elsewhere',
  });
  const r = merge([{ ...a, favorite: 0, hidden: 0 }], [b]);
  assert.equal(r.added.length, 1);
  assert.equal(r.mergedFamilies.length, 0);
});

test('overlapping locations but dissimilar text → both kept', () => {
  const a = entry({ text: 'The impediment to action advances action.' });
  const b = entry({
    text: 'Waste no more time arguing what a good man should be. Be one.',
    location: { start: 15, end: 25 },
  });
  const r = merge([{ ...a, favorite: 0, hidden: 0 }], [b]);
  assert.equal(r.added.length, 1);
  assert.equal(r.mergedFamilies.length, 0);
});

test('≥0.9 character overlap without strict containment still merges', () => {
  const base =
    'It is not death that a man should fear, but he should fear never beginning to live at all';
  const variant = base.replace('fear never', 'dread never'); // tiny edit
  const a = entry({ text: base });
  const b = entry({ text: `${variant} truly`, location: { start: 12, end: 22 } });
  const r = merge([{ ...a, favorite: 0, hidden: 0 }], [b]);
  assert.equal(r.mergedFamilies.length, 1, 'near-identical texts form a family');
  assert.equal(r.mergedFamilies[0].survivor.id, b.id, 'longer variant wins');
});

test('equal length → latest addedAt wins; null addedAt loses to a dated entry', () => {
  const older = entry({ text: 'same length text!', addedAt: '2025-01-01T00:00:00' });
  const newer = entry({
    text: 'same length text!',
    location: { start: 10, end: 21 },
    addedAt: '2025-06-01T00:00:00',
  });
  const r = merge([{ ...older, favorite: 0, hidden: 0 }], [newer]);
  assert.equal(r.mergedFamilies[0].survivor.id, newer.id);

  const undated = entry({ text: 'same length text!', addedAt: null, location: { start: 11, end: 19 } });
  const r2 = merge([{ ...older, favorite: 0, hidden: 0 }], [undated]);
  assert.equal(r2.mergedFamilies[0].survivor.id, older.id);
});

test('survivor inherits favorite/hidden from any family member', () => {
  const short = entry({ text: 'a promising start' });
  const long = entry({
    text: 'a promising start, carried through to the end',
    location: { start: 10, end: 24 },
    addedAt: '2025-06-01T00:00:00',
  });
  const r = merge([{ ...short, favorite: 1, hidden: 1 }], [long]);
  assert.equal(r.mergedFamilies[0].survivor.favorite, 1);
  assert.equal(r.mergedFamilies[0].survivor.hidden, 1);
});

test('batch-only family (both versions in one import) → one new presence, one merged', () => {
  const short = entry({ text: 'brevity is' });
  const long = entry({
    text: 'brevity is the soul of wit',
    location: { start: 10, end: 26 },
    addedAt: '2025-06-01T00:00:00',
  });
  const r = merge([], [short, long]);
  assert.equal(r.added.length, 1);
  assert.equal(r.added[0].id, long.id);
  assert.equal(r.report.newCount, 1);
  assert.equal(r.report.mergedCount, 1);
});

test('report: clippingLimitCount passthrough and perBook added counts', () => {
  const r = merge(
    [],
    [
      entry({ title: 'Alpha', bookKey: 'alpha|a' }),
      entry({ title: 'Alpha', bookKey: 'alpha|a', location: { start: 99, end: 104 } }),
      entry({ title: 'Beta', bookKey: 'beta|b' }),
    ],
    { clippingLimitCount: 3 }
  );
  assert.equal(r.report.clippingLimitCount, 3);
  assert.deepEqual(r.report.perBook, [
    { title: 'Alpha', added: 2 },
    { title: 'Beta', added: 1 },
  ]);
});

test('idempotency: fixture parsed + merged twice → second import adds nothing', () => {
  const fixture = readFileSync(
    fileURLToPath(new URL('../fixtures/MyClippings.sample.txt', import.meta.url)),
    'utf8'
  );
  const first = parseClippings(fixture);
  const r1 = merge([], first.highlights, {
    clippingLimitCount: first.skipped.clippingLimit,
  });
  assert.equal(r1.report.newCount, 5, 'fixture nets 5 unique highlights');
  assert.equal(r1.report.mergedCount, 1, 'W&P re-edit collapses');
  assert.equal(r1.ignoredExact, 1, 'exact duplicate ignored');

  const store = applyMerge([], r1);
  assert.equal(store.length, 5);

  const second = parseClippings(fixture);
  const r2 = merge(store, second.highlights, {
    clippingLimitCount: second.skipped.clippingLimit,
  });
  assert.equal(r2.report.newCount, 0, 'RE-IMPORT MUST BE IDEMPOTENT');
  const store2 = applyMerge(store, r2);
  assert.deepEqual(
    store2.map((h) => h.id).sort(),
    store.map((h) => h.id).sort(),
    'store contents unchanged after re-import'
  );
});

test('applyMerge preserves flags set between imports (hide survives re-import)', () => {
  const fixture = readFileSync(
    fileURLToPath(new URL('../fixtures/MyClippings.sample.txt', import.meta.url)),
    'utf8'
  );
  const r1 = merge([], parseClippings(fixture).highlights);
  const store = applyMerge([], r1).map((h) => ({ ...h, hidden: 1 })); // user hides all
  const r2 = merge(store, parseClippings(fixture).highlights);
  const store2 = applyMerge(store, r2);
  assert.ok(store2.every((h) => h.hidden === 1), 'hidden flags survive re-import');
});

// A highlight re-edited twice on-device appends three progressive versions.
// The DB write set must contain only the FINAL survivor — an intermediate
// version that won one family and lost the next must never be written.
const chain = () => {
  const v1 = entry({
    text: 'The impediment to action',
    location: { start: 320, end: 322 },
    addedAt: '2025-06-08T07:12:09',
  });
  const v2 = entry({
    text: 'The impediment to action advances action.',
    location: { start: 320, end: 324 },
    addedAt: '2025-06-08T07:14:00',
  });
  const v3 = entry({
    text: 'The impediment to action advances action. What stands in the way becomes the way.',
    location: { start: 320, end: 326 },
    addedAt: '2025-06-08T07:16:30',
  });
  return { v1, v2, v3 };
};

test('mergeWrites: progressive re-edit chain in one batch writes only the final survivor', () => {
  const { v1, v2, v3 } = chain();
  const result = merge([], [v1, v2, v3]);
  const merged = applyMerge([], result);
  assert.deepEqual(merged.map((h) => h.id), [v3.id], 'memory keeps only v3');

  const { put, removeIds } = mergeWrites(result, merged);
  assert.deepEqual([...new Set(put.map((e) => e.id))], [v3.id],
    'stale intermediate v2 must NOT be written to the DB');
  assert.ok(!removeIds.includes(v3.id), 'final survivor is never deleted');
});

test('mergeWrites: chain across store + import keeps DB in sync with memory', () => {
  const { v1, v2, v3 } = chain();
  const store = [{ ...v1, favorite: 1, hidden: 0 }];
  const result = merge(store, [v2, v3]);
  const merged = applyMerge(store, result);
  assert.deepEqual(merged.map((h) => h.id), [v3.id]);
  assert.equal(merged[0].favorite, 1, 'flags ride the chain to the final survivor');

  const { put, removeIds } = mergeWrites(result, merged);
  assert.deepEqual([...new Set(put.map((e) => e.id))], [v3.id]);
  assert.ok(removeIds.includes(v1.id), 'superseded store entry is deleted');
  assert.ok(!removeIds.includes(v3.id));
});
