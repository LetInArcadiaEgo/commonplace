// Gate 5 check: the service worker's PRECACHE list must cover every file
// in public/ (sw.js itself excepted — the browser manages the worker).
// Exits non-zero on any mismatch.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const publicDir = fileURLToPath(new URL('../public', import.meta.url));

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const onDisk = walk(publicDir)
  .map((f) => relative(publicDir, f))
  .filter((f) => f !== 'sw.js' && !f.endsWith('.DS_Store'))
  .sort();

const sw = readFileSync(join(publicDir, 'sw.js'), 'utf8');
const listMatch = sw.match(/const PRECACHE = \[([^\]]*)\]/s);
if (!listMatch) {
  console.error('FAIL: could not find PRECACHE in sw.js');
  process.exit(1);
}
const precached = [...listMatch[1].matchAll(/'([^']+)'/g)]
  .map((m) => m[1])
  .filter((p) => p !== './')
  .sort();

const missing = onDisk.filter((f) => !precached.includes(f));
const stale = precached.filter((f) => !onDisk.includes(f));

console.log(`files in public/ (excluding sw.js): ${onDisk.length}`);
console.log(`precache entries (excluding './'):  ${precached.length}`);
if (missing.length) console.error('MISSING from precache:', missing);
if (stale.length) console.error('STALE in precache (no such file):', stale);
if (missing.length || stale.length) process.exit(1);
console.log('PASS: precache list matches public/ exactly');
