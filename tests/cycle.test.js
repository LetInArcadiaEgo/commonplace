import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCycle, next, rebuild } from '../public/js/cycle.js';

// Deterministic PRNG (mulberry32) so shuffle behavior is reproducible.
function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ids = (n) => Array.from({ length: n }, (_, i) => `q${i}`);

test('buildCycle: order is a permutation of the pool, cursor at 0', () => {
  const pool = ids(20);
  const state = buildCycle(pool, prng(1));
  assert.equal(state.cursor, 0);
  assert.deepEqual([...state.order].sort(), [...pool].sort());
  assert.notDeepEqual(state.order, pool, 'seed 1 should actually shuffle 20 items');
});

test('full coverage: every id appears exactly once before any repeat', () => {
  const pool = ids(50);
  let state = buildCycle(pool, prng(2));
  const seen = [];
  for (let i = 0; i < pool.length; i++) {
    const out = next(state, prng(100 + i));
    state = out.state;
    seen.push(out.id);
  }
  assert.deepEqual([...seen].sort(), [...pool].sort(), 'first pass covers the pool');
  assert.equal(new Set(seen).size, pool.length, 'no repeats within a pass');
});

test('exhaustion reshuffles; the first id of the new pass never repeats the last shown', () => {
  for (let seed = 1; seed <= 50; seed++) {
    const rand = prng(seed);
    let state = buildCycle(ids(7), rand);
    let prev = null;
    for (let i = 0; i < 7 * 4; i++) {
      const out = next(state, rand);
      state = out.state;
      assert.notEqual(out.id, prev, `immediate repeat at draw ${i}, seed ${seed}`);
      prev = out.id;
    }
  }
});

test('second pass still covers everything exactly once', () => {
  const rand = prng(9);
  let state = buildCycle(ids(10), rand);
  for (let i = 0; i < 10; i++) state = next(state, rand).state;
  const secondPass = [];
  for (let i = 0; i < 10; i++) {
    const out = next(state, rand);
    state = out.state;
    secondPass.push(out.id);
  }
  assert.deepEqual([...secondPass].sort(), [...ids(10)].sort());
});

test('single-item pool: next() keeps returning it without erroring', () => {
  const rand = prng(3);
  let state = buildCycle(['only'], rand);
  for (let i = 0; i < 3; i++) {
    const out = next(state, rand);
    state = out.state;
    assert.equal(out.id, 'only');
  }
});

test('empty pool: next() returns null id', () => {
  const rand = prng(4);
  const out = next(buildCycle([], rand), rand);
  assert.equal(out.id, null);
});

test('rebuild: unseen ids (including brand-new) come before already-seen ids', () => {
  const rand = prng(5);
  let state = buildCycle(ids(10), rand);
  const seenIds = [];
  for (let i = 0; i < 4; i++) {
    const out = next(state, rand);
    state = out.state;
    seenIds.push(out.id);
  }
  const newPool = [...ids(10), 'new1', 'new2'];
  const rebuilt = rebuild(state, newPool, rand);
  assert.equal(rebuilt.cursor, 0);
  assert.deepEqual([...rebuilt.order].sort(), [...newPool].sort());
  const positions = new Map(rebuilt.order.map((id, i) => [id, i]));
  const maxUnseen = Math.max(
    ...newPool.filter((id) => !seenIds.includes(id)).map((id) => positions.get(id))
  );
  const minSeen = Math.min(...seenIds.map((id) => positions.get(id)));
  assert.ok(maxUnseen < minSeen, 'every unseen id precedes every seen id');
});

test('rebuild: ids removed from the pool (filtered/hidden) drop out of the order', () => {
  const rand = prng(6);
  const state = buildCycle(ids(6), rand);
  const rebuilt = rebuild(state, ['q0', 'q2', 'q4'], rand);
  assert.deepEqual([...rebuilt.order].sort(), ['q0', 'q2', 'q4']);
});
