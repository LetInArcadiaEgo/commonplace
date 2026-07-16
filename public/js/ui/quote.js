// The quote screen — the whole point of the app. One quote, generously set;
// attribution at the bottom; tap or swipe-left advances through the cycle.
import { el, icons, iconButton } from './dom.js';
import { showToast } from './toast.js';
import { openFilterSheet } from './filter.js';

const TRUNCATE_AT = 380;

function tierFor(text) {
  if (text.length <= 140) return 'tier-l';
  if (text.length <= 400) return 'tier-m';
  return 'tier-s';
}

// Cut at a word boundary near the limit so the fade never splits a word.
function truncate(text) {
  const slice = text.slice(0, TRUNCATE_AT);
  const cut = slice.lastIndexOf(' ');
  return slice.slice(0, cut > 200 ? cut : TRUNCATE_AT) + '…';
}

function attributionText(h) {
  return h.author ? `${h.title} — ${h.author}` : h.title;
}

async function copyQuote(h) {
  const text = `“${h.text}”\n— ${attributionText(h)}`;
  try {
    await navigator.clipboard.writeText(text);
    showToast('Copied');
  } catch {
    showToast('Couldn’t copy — is clipboard access allowed?');
  }
}

async function shareQuote(h) {
  const text = `“${h.text}”\n— ${attributionText(h)}`;
  if (navigator.share) {
    try {
      await navigator.share({ text });
    } catch {
      /* user cancelled the sheet — nothing to do */
    }
  } else {
    await copyQuote(h);
  }
}

// The swipe plays only when a quote newly arrives — not on re-renders
// caused by favoriting, expanding, or navigating back.
let lastShownId = null;

export function renderQuote(container, store) {
  const { state } = store;
  const h = store.current();

  const filterActive =
    state.filter.favorites || state.filter.books.length > 0;

  const topbar = el(
    'header',
    { class: 'topbar' },
    iconButton({
      icon: 'library',
      label: 'Library',
      onclick: () => (location.hash = '#/library'),
    }),
    iconButton({
      icon: 'filter',
      label: 'Filter',
      cls: filterActive ? 'is-active' : '',
      onclick: () => openFilterSheet(store),
    })
  );

  // Empty states give direction, not mood — and name the actual cause.
  if (!h) {
    const anyAtAll = state.highlights.length > 0;
    let title;
    let action;
    if (!anyAtAll) {
      title = 'No highlights yet — import your My Clippings.txt.';
      action = el('a', { class: 'btn btn-primary', href: '#/import' }, 'Import highlights');
    } else if (filterActive) {
      title = 'Nothing matches your filter.';
      action = el('button', {
        class: 'btn btn-primary',
        type: 'button',
        onclick: () => store.setFilter({ books: [], favorites: false }),
      }, 'Show all highlights');
    } else {
      title = 'Everything is hidden — unhide highlights from their book pages in the Library.';
      action = el('a', { class: 'btn btn-primary', href: '#/library' }, 'Open Library');
    }
    container.append(
      el(
        'section',
        { class: 'screen quote-screen' },
        topbar,
        el('div', { class: 'empty-state' },
          el('p', { class: 'empty-title' }, title),
          action)
      )
    );
    return;
  }

  const isNewArrival = h.id !== lastShownId;
  lastShownId = h.id;

  const needsTruncate = h.text.length > 400 && !state.expanded;
  const shownText = needsTruncate ? truncate(h.text) : h.text;

  const quoteText = el(
    'blockquote',
    { class: `quote-text ${tierFor(h.text)}` },
    el('span', { class: 'swipe', 'aria-hidden': 'true' }),
    shownText
  );

  const quoteBlock = el(
    'figure',
    { class: `quote ${isNewArrival ? 'arrive' : ''} ${state.expanded ? 'is-expanded' : ''}` },
    needsTruncate
      ? el('div', { class: 'quote-clamp' }, quoteText)
      : quoteText,
    needsTruncate &&
      el('button', {
        class: 'more-btn',
        type: 'button',
        onclick: (e) => {
          e.stopPropagation();
          store.setExpanded(true);
        },
      }, 'More')
  );

  const starBtn = iconButton({
    icon: 'star',
    label: h.favorite ? 'Remove from favorites' : 'Add to favorites',
    cls: h.favorite ? 'is-starred' : '',
    onclick: () => store.toggleFavorite(h.id),
  });
  starBtn.setAttribute('aria-pressed', h.favorite ? 'true' : 'false');

  const actions = el(
    'div',
    { class: 'actions' },
    iconButton({ icon: 'copy', label: 'Copy quote', onclick: () => copyQuote(h) }),
    iconButton({ icon: 'share', label: 'Share quote', onclick: () => shareQuote(h) }),
    starBtn,
    iconButton({
      icon: 'hide',
      label: 'Hide this highlight',
      onclick: () => {
        const id = h.id;
        store.setHidden(id, true);
        showToast('Hidden', {
          action: { label: 'Undo', fn: () => store.setHidden(id, false) },
        });
      },
    })
  );

  const stage = el('div', { class: 'quote-stage' }, quoteBlock);

  const screen = el(
    'section',
    { class: 'screen quote-screen' },
    topbar,
    stage,
    el(
      'footer',
      { class: 'quote-foot' },
      el('p', { class: 'attribution' }, attributionText(h)),
      actions
    )
  );

  // Tap anywhere except interactive elements → next quote ("tap anywhere",
  // PRD §3 — the whole screen advances, not just the central stage).
  screen.addEventListener('click', (e) => {
    if (e.target.closest('button, a, input, textarea')) return;
    store.next();
  });
  // Swipe left → next.
  let touchX = null;
  let touchY = null;
  screen.addEventListener('touchstart', (e) => {
    touchX = e.changedTouches[0].clientX;
    touchY = e.changedTouches[0].clientY;
  }, { passive: true });
  screen.addEventListener('touchend', (e) => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    const dy = e.changedTouches[0].clientY - touchY;
    touchX = touchY = null;
    if (dx < -60 && Math.abs(dy) < 80) store.next();
  }, { passive: true });

  container.append(screen);
}
