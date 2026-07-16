// Merge freshly parsed highlights into the existing collection.
//
// My Clippings.txt is an append-only log: re-editing a highlight on-device
// appends a new overlapping entry and keeps the old one, and deleting removes
// nothing. So a re-import must (a) skip exact duplicates by id, and (b)
// collapse "duplicate families" — same book, overlapping locations, and
// near-identical text — keeping the best version while preserving the
// favorite/hidden flags the user set in the app.

const collapseWs = (s) => s.trim().replace(/\s+/g, ' ');

function bigramCounts(s) {
  const counts = new Map();
  for (let i = 0; i < s.length - 1; i++) {
    const g = s.slice(i, i + 2);
    counts.set(g, (counts.get(g) || 0) + 1);
  }
  return counts;
}

// Sørensen–Dice coefficient over character bigrams — the "character overlap"
// measure. 1 for identical strings, ~0 for unrelated ones.
function similarity(a, b) {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const ca = bigramCounts(a);
  const cb = bigramCounts(b);
  let shared = 0;
  for (const [g, n] of ca) shared += Math.min(n, cb.get(g) || 0);
  return (2 * shared) / (a.length - 1 + b.length - 1);
}

function sameFamily(a, b) {
  if (a.bookKey !== b.bookKey) return false;
  if (a.location.start > b.location.end || b.location.start > a.location.end) {
    return false;
  }
  const ta = collapseWs(a.text);
  const tb = collapseWs(b.text);
  return ta.includes(tb) || tb.includes(ta) || similarity(ta, tb) >= 0.9;
}

// Longest text wins; ties go to the latest addedAt (null = oldest);
// full tie keeps `a` so store entries beat identical-scoring newcomers.
function better(a, b) {
  const la = collapseWs(a.text).length;
  const lb = collapseWs(b.text).length;
  if (la !== lb) return la > lb ? a : b;
  const da = a.addedAt || '';
  const db = b.addedAt || '';
  return db > da ? b : a;
}

export function merge(existing, incoming, { clippingLimitCount = 0 } = {}) {
  // live = current survivors: store entries plus accepted incoming ones.
  // presenceExisted distinguishes "upgrade of something already stored"
  // from "genuinely new highlight" for honest report counts.
  const live = new Map(
    existing.map((e) => [e.id, { entry: e, presenceExisted: true }])
  );
  let ignoredExact = 0;
  const mergedFamilies = [];

  for (const raw of incoming) {
    if (live.has(raw.id)) {
      ignoredExact += 1;
      continue;
    }
    const e = { favorite: 0, hidden: 0, ...raw, isNew: true };

    const family = [...live.values()].filter((c) => sameFamily(e, c.entry));
    if (family.length === 0) {
      live.set(e.id, { entry: e, presenceExisted: false });
      continue;
    }

    const members = [...family.map((c) => c.entry), e];
    let survivor = members[0];
    for (const m of members.slice(1)) survivor = better(survivor, m);
    survivor = {
      ...survivor,
      favorite: members.some((m) => m.favorite) ? 1 : 0,
      hidden: members.some((m) => m.hidden) ? 1 : 0,
    };

    const presenceExisted = family.some((c) => c.presenceExisted);
    for (const c of family) live.delete(c.entry.id);
    live.set(survivor.id, { entry: survivor, presenceExisted });
    mergedFamilies.push({
      survivor,
      replaced: members.filter((m) => m.id !== survivor.id),
    });
  }

  const added = [...live.values()]
    .filter((c) => !c.presenceExisted)
    .map((c) => {
      const { isNew, ...entry } = c.entry;
      return entry;
    });
  const cleanFamilies = mergedFamilies.map((f) => {
    const { isNew, ...survivor } = f.survivor;
    return {
      survivor,
      replaced: f.replaced.map(({ isNew: _, ...r }) => r),
    };
  });

  const byTitle = new Map();
  for (const e of added) byTitle.set(e.title, (byTitle.get(e.title) || 0) + 1);
  const perBook = [...byTitle]
    .map(([title, count]) => ({ title, added: count }))
    .sort((a, b) => b.added - a.added || a.title.localeCompare(b.title));

  return {
    added,
    ignoredExact,
    mergedFamilies: cleanFamilies,
    report: {
      newCount: added.length,
      mergedCount: cleanFamilies.reduce((n, f) => n + f.replaced.length, 0),
      clippingLimitCount,
      perBook,
    },
  };
}

// Pure application of a merge result to a stored collection:
// drop replaced entries, upsert survivors, insert new ones.
export function applyMerge(existing, result) {
  const byId = new Map(existing.map((e) => [e.id, e]));
  for (const fam of result.mergedFamilies) {
    for (const r of fam.replaced) byId.delete(r.id);
    byId.set(fam.survivor.id, fam.survivor);
  }
  for (const e of result.added) byId.set(e.id, e);
  return [...byId.values()];
}

// The database write set for a merge. A progressive re-edit chain can make
// one entry the survivor of an early family and a casualty of a later one —
// only entries still present in the final merged collection may be written,
// and nothing in that collection may be deleted.
export function mergeWrites(result, mergedCollection) {
  const finalIds = new Set(mergedCollection.map((e) => e.id));
  const put = [
    ...result.added,
    ...result.mergedFamilies.map((f) => f.survivor),
  ].filter((e) => finalIds.has(e.id));
  const removeIds = [
    ...new Set(result.mergedFamilies.flatMap((f) => f.replaced.map((r) => r.id))),
  ].filter((id) => !finalIds.has(id));
  return { put, removeIds };
}
