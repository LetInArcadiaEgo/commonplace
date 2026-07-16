// Persisted shuffle cycle: every eligible highlight appears exactly once
// before anything repeats. State is a plain { order, cursor } object — pure
// functions in and out, persistence and RNG are the caller's business.

export function shuffle(items, random) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function buildCycle(ids, random) {
  return { order: shuffle(ids, random), cursor: 0 };
}

// Advance the cycle. On exhaustion, reshuffle for a fresh pass — but never
// let the new pass open with the id that was just shown.
export function next(state, random) {
  const { order, cursor } = state;
  if (order.length === 0) return { state, id: null };
  if (cursor < order.length) {
    return { state: { order, cursor: cursor + 1 }, id: order[cursor] };
  }
  const lastShown = order[order.length - 1];
  const reshuffled = shuffle(order, random);
  if (reshuffled.length > 1 && reshuffled[0] === lastShown) {
    const j = 1 + Math.floor(random() * (reshuffled.length - 1));
    [reshuffled[0], reshuffled[j]] = [reshuffled[j], reshuffled[0]];
  }
  return { state: { order: reshuffled, cursor: 1 }, id: reshuffled[0] };
}

// Rebuild after a filter change or import. Ids the user has not yet seen in
// the current pass (plus brand-new ones) come first so a rebuild never causes
// early repeats; already-seen survivors follow.
export function rebuild(state, eligibleIds, random) {
  const seen = new Set(state.order.slice(0, state.cursor));
  const unseen = eligibleIds.filter((id) => !seen.has(id));
  const seenStillEligible = eligibleIds.filter((id) => seen.has(id));
  return {
    order: [...shuffle(unseen, random), ...shuffle(seenStillEligible, random)],
    cursor: 0,
  };
}
