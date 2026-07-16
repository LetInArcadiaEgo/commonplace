// Thin promise wrapper around IndexedDB. No app logic lives here.
// Transactions are kept short and never span awaits of non-IDB work
// (Safari aborts transactions that do).
//
// favorite/hidden are stored as 0/1, not booleans: booleans are not valid
// IndexedDB keys, and the `hidden` index must be queryable.

const DB_NAME = 'commonplace';
const DB_VERSION = 1;

let dbPromise = null;

export function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        const highlights = db.createObjectStore('highlights', { keyPath: 'id' });
        highlights.createIndex('bookKey', 'bookKey');
        highlights.createIndex('hidden', 'hidden');
        db.createObjectStore('kv');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('transaction aborted'));
  });
}

function request(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getAllHighlights() {
  const db = await openDb();
  return request(db.transaction('highlights').objectStore('highlights').getAll());
}

// One transaction for the whole write set so an import is all-or-nothing.
export async function writeHighlights({ put = [], removeIds = [] }) {
  const db = await openDb();
  const tx = db.transaction('highlights', 'readwrite');
  const store = tx.objectStore('highlights');
  for (const id of removeIds) store.delete(id);
  for (const entry of put) store.put(entry);
  return txDone(tx);
}

export async function updateHighlight(id, patch) {
  const db = await openDb();
  const tx = db.transaction('highlights', 'readwrite');
  const store = tx.objectStore('highlights');
  const current = await request(store.get(id));
  if (current) store.put({ ...current, ...patch });
  return txDone(tx);
}

export async function kvGet(key) {
  const db = await openDb();
  return request(db.transaction('kv').objectStore('kv').get(key));
}

export async function kvSet(key, value) {
  const db = await openDb();
  const tx = db.transaction('kv', 'readwrite');
  tx.objectStore('kv').put(value, key);
  return txDone(tx);
}

export async function kvGetAll() {
  const db = await openDb();
  const store = db.transaction('kv').objectStore('kv');
  const [keys, values] = await Promise.all([
    request(store.getAllKeys()),
    request(store.getAll()),
  ]);
  return Object.fromEntries(keys.map((k, i) => [k, values[i]]));
}

// Full replace, used by backup restore: clear and refill each store.
export async function replaceAll({ highlights, kv }) {
  const db = await openDb();
  const tx = db.transaction(['highlights', 'kv'], 'readwrite');
  const hs = tx.objectStore('highlights');
  hs.clear();
  for (const h of highlights) hs.put(h);
  const kvs = tx.objectStore('kv');
  kvs.clear();
  for (const [k, v] of Object.entries(kv)) kvs.put(v, k);
  return txDone(tx);
}
