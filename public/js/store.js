// Application state and actions, composed from the unit-tested modules.
// Views subscribe; every mutation persists to IndexedDB and emits.

import * as db from './db.js';
import { merge, applyMerge, mergeWrites } from './dedupe.js';
import { buildCycle, next as cycleNext, rebuild } from './cycle.js';
import { parseClippings } from './parser.js';
import { exportBackup, importBackup } from './backup.js';

const sameSet = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));

export function createStore() {
  const state = {
    ready: false,
    highlights: [],
    notes: [],
    filter: { books: [], favorites: false },
    theme: 'auto',
    cycle: { order: [], cursor: 0 },
    currentId: null,
    expanded: false, // "More" state for the current quote
    onboarded: false,
    persisted: null, // navigator.storage.persist() outcome, set after import
  };
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => fn());
  const rnd = Math.random;

  const eligibleIds = () =>
    state.highlights
      .filter(
        (h) =>
          !h.hidden &&
          (!state.filter.favorites || h.favorite) &&
          (state.filter.books.length === 0 ||
            state.filter.books.includes(h.bookKey))
      )
      .map((h) => h.id);

  function syncCycle(force = false) {
    const pool = eligibleIds();
    const have = new Set(state.cycle.order);
    if (force || !sameSet(new Set(pool), have)) {
      state.cycle = state.cycle.order.length
        ? rebuild(state.cycle, pool, rnd)
        : buildCycle(pool, rnd);
      db.kvSet('cycle', state.cycle);
    }
  }

  function advance() {
    syncCycle();
    const out = cycleNext(state.cycle, rnd);
    state.cycle = out.state;
    state.currentId = out.id;
    state.expanded = false;
    db.kvSet('cycle', state.cycle);
    emit();
  }

  const persistPrefs = () =>
    db.kvSet('prefs', { theme: state.theme, filter: state.filter });

  return {
    state,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    async init() {
      state.highlights = await db.getAllHighlights();
      const [prefs, cycle, notes, onboarded, persisted] = await Promise.all([
        db.kvGet('prefs'),
        db.kvGet('cycle'),
        db.kvGet('notes'),
        db.kvGet('onboarded'),
        db.kvGet('persisted'),
      ]);
      if (prefs) {
        state.theme = prefs.theme ?? 'auto';
        state.filter = prefs.filter ?? state.filter;
      }
      if (cycle) state.cycle = cycle;
      state.notes = notes ?? [];
      state.onboarded = Boolean(onboarded);
      state.persisted = persisted ?? null;
      if (eligibleIds().length) advance();
      state.ready = true;
      emit();
    },

    current() {
      return state.highlights.find((h) => h.id === state.currentId) ?? null;
    },
    next: advance,

    setExpanded(v) {
      state.expanded = v;
      emit();
    },

    async toggleFavorite(id) {
      const h = state.highlights.find((x) => x.id === id);
      if (!h) return;
      h.favorite = h.favorite ? 0 : 1;
      await db.updateHighlight(id, { favorite: h.favorite });
      if (state.filter.favorites) syncCycle(true);
      emit();
    },

    async setHidden(id, hidden) {
      const h = state.highlights.find((x) => x.id === id);
      if (!h) return;
      h.hidden = hidden ? 1 : 0;
      await db.updateHighlight(id, { hidden: h.hidden });
      syncCycle(true);
      if (hidden && state.currentId === id) advance();
      // Undoing the hide that emptied the pool must bring a quote back.
      else if (!hidden && !state.currentId && eligibleIds().length) advance();
      else emit();
    },

    setFilter(filter) {
      state.filter = filter;
      persistPrefs();
      syncCycle(true);
      if (!state.currentId || !state.cycle.order.includes(state.currentId)) {
        advance();
      } else {
        emit();
      }
    },

    setTheme(theme) {
      state.theme = theme;
      persistPrefs();
      emit();
    },

    async completeOnboarding() {
      state.onboarded = true;
      await db.kvSet('onboarded', true);
      emit();
    },

    async setPersisted(value) {
      state.persisted = value;
      await db.kvSet('persisted', value);
      emit();
    },

    // Import raw My Clippings text. Returns the report for the UI.
    async importText(text) {
      const parsed = parseClippings(text);
      const result = merge(state.highlights, parsed.highlights, {
        clippingLimitCount: parsed.skipped.clippingLimit,
      });
      state.highlights = applyMerge(state.highlights, result);
      // mergeWrites keeps the DB exactly in sync with memory: a progressive
      // re-edit chain must not write its superseded intermediate versions.
      await db.writeHighlights(mergeWrites(result, state.highlights));
      // Notes are stored (exact-id union) but not displayed in v1.
      const noteIds = new Set(state.notes.map((n) => n.id));
      state.notes = [
        ...state.notes,
        ...parsed.notes.filter((n) => !noteIds.has(n.id)),
      ];
      await db.kvSet('notes', state.notes);
      syncCycle(true);
      // The displayed quote may have been merged away (re-edited highlight);
      // advance so the screen never strands on a dead id.
      const currentGone =
        state.currentId &&
        !state.highlights.some((h) => h.id === state.currentId);
      if ((!state.currentId || currentGone) && eligibleIds().length) advance();
      else emit();
      return {
        ...result.report,
        unrecognized: parsed.skipped.unrecognized.length,
        noteCount: parsed.notes.length,
      };
    },

    exportEnvelope() {
      return exportBackup({
        highlights: state.highlights,
        kv: {
          prefs: { theme: state.theme, filter: state.filter },
          cycle: state.cycle,
          notes: state.notes,
          onboarded: state.onboarded,
        },
      });
    },

    async restoreEnvelope(input) {
      const { highlights, kv } = importBackup(input);
      await db.replaceAll({ highlights, kv });
      state.highlights = highlights;
      state.notes = kv.notes ?? [];
      state.theme = kv.prefs?.theme ?? 'auto';
      state.filter = kv.prefs?.filter ?? { books: [], favorites: false };
      state.cycle = kv.cycle ?? { order: [], cursor: 0 };
      state.onboarded = Boolean(kv.onboarded ?? true);
      state.currentId = null;
      syncCycle(true);
      if (eligibleIds().length) advance();
      else emit();
      return highlights.length;
    },

    // Visible (non-hidden) highlights grouped per book.
    books() {
      const map = new Map();
      for (const h of state.highlights) {
        if (h.hidden) continue;
        const entry = map.get(h.bookKey) ?? {
          key: h.bookKey,
          title: h.title,
          author: h.author,
          count: 0,
        };
        entry.count += 1;
        map.set(h.bookKey, entry);
      }
      return [...map.values()].sort((a, b) => a.title.localeCompare(b.title));
    },

    bookHighlights(key) {
      return state.highlights
        .filter((h) => h.bookKey === key)
        .sort((a, b) => a.location.start - b.location.start);
    },

    favoritesCount() {
      return state.highlights.filter((h) => h.favorite && !h.hidden).length;
    },
    visibleCount() {
      return state.highlights.filter((h) => !h.hidden).length;
    },

    search(query) {
      const fold = (s) =>
        s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const q = fold(query.trim());
      if (!q) return [];
      return state.highlights.filter((h) => fold(h.text).includes(q));
    },

    // Test seam: replace everything, used by __seedForTests on localhost.
    async seed({ highlights = [], kv = {} }) {
      const withFlags = highlights.map((h) => ({
        favorite: 0,
        hidden: 0,
        ...h,
      }));
      await db.replaceAll({ highlights: withFlags, kv });
      state.highlights = withFlags;
      state.notes = kv.notes ?? [];
      state.onboarded = kv.onboarded !== undefined ? Boolean(kv.onboarded) : true;
      await db.kvSet('onboarded', state.onboarded);
      state.cycle = { order: [], cursor: 0 };
      state.currentId = null;
      syncCycle(true);
      if (eligibleIds().length) advance();
      else emit();
    },
  };
}
