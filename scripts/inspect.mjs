// Usage: node scripts/inspect.mjs <path-to-My-Clippings.txt>
// Prints collection stats for a clippings file without touching any app data.
import { readFileSync } from 'node:fs';
import { parseClippings } from '../public/js/parser.js';

const path = process.argv[2];
if (!path) {
  console.error('usage: node scripts/inspect.mjs <path-to-My-Clippings.txt>');
  process.exit(1);
}

const { highlights, notes, skipped } = parseClippings(readFileSync(path, 'utf8'));

const total =
  highlights.length + notes.length + skipped.bookmarks +
  skipped.clippingLimit + skipped.empty + skipped.unrecognized.length;

const perBook = new Map();
for (const h of highlights) {
  const label = h.author ? `${h.title} — ${h.author}` : h.title;
  perBook.set(label, (perBook.get(label) || 0) + 1);
}

console.log(`Total entries:        ${total}`);
console.log(`Highlights:           ${highlights.length} across ${perBook.size} books`);
for (const [book, count] of [...perBook].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${String(count).padStart(4)}  ${book}`);
}
console.log(`Notes:                ${notes.length}`);
console.log(`Bookmarks (skipped):  ${skipped.bookmarks}`);
console.log(`Clipping limit hits:  ${skipped.clippingLimit}`);
console.log(`Empty (skipped):      ${skipped.empty}`);
console.log(`Unrecognized:         ${skipped.unrecognized.length}`);
if (skipped.unrecognized.length) {
  console.log('\nFirst unrecognized entry (raw):');
  console.log(skipped.unrecognized[0].slice(0, 300));
}
