import test from 'node:test';
import assert from 'node:assert/strict';
import { exportBackup, importBackup } from '../public/js/backup.js';

const data = {
  highlights: [
    {
      id: 'abc123', title: 'T', author: 'A', bookKey: 't|a',
      text: 'body\nwith newline', location: { start: 1, end: 2 },
      page: 4, addedAt: '2025-03-04T23:12:45', rawDate: 'raw',
      favorite: 1, hidden: 0,
    },
  ],
  kv: {
    prefs: { theme: 'auto', filter: { books: [], favoritesOnly: false } },
    cycle: { order: ['abc123'], cursor: 1 },
    notes: [{ id: 'n1', text: 'a note' }],
  },
};

test('envelope carries app name, version 1, exportedAt, and the data', () => {
  const env = exportBackup(data, '2026-07-15T12:00:00');
  assert.equal(env.app, 'commonplace');
  assert.equal(env.version, 1);
  assert.equal(env.exportedAt, '2026-07-15T12:00:00');
  assert.deepEqual(env.highlights, data.highlights);
  assert.deepEqual(env.kv, data.kv);
});

test('round-trip through JSON is lossless', () => {
  const json = JSON.stringify(exportBackup(data, '2026-07-15T12:00:00'));
  const restored = importBackup(JSON.parse(json));
  assert.deepEqual(restored, { highlights: data.highlights, kv: data.kv });
});

test('importBackup accepts a raw JSON string too', () => {
  const json = JSON.stringify(exportBackup(data, '2026-07-15T12:00:00'));
  assert.deepEqual(importBackup(json).highlights, data.highlights);
});

test('rejects wrong app, wrong version, and malformed payloads', () => {
  const env = exportBackup(data, '2026-07-15T12:00:00');
  assert.throws(() => importBackup({ ...env, app: 'somethingelse' }), /not a commonplace backup/i);
  assert.throws(() => importBackup({ ...env, version: 2 }), /version/i);
  assert.throws(() => importBackup('not json at all'), /parse|json/i);
  assert.throws(() => importBackup({ app: 'commonplace', version: 1 }), /highlights/i);
  assert.throws(() => importBackup(null), /backup/i);
});
