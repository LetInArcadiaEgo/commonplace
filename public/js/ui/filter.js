// Bottom sheet: All / Favorites / per-book multi-toggle. Selection persists
// and the cycle rebuilds on change (the store handles both).
import { el, icons } from './dom.js';

export function openFilterSheet(store) {
  const root = document.getElementById('sheet-root');
  root.textContent = '';

  const close = () => {
    root.textContent = '';
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (e) => {
    if (e.key === 'Escape') close();
  };
  document.addEventListener('keydown', onKey);

  const render = () => {
    // Re-renders replace the DOM; keep keyboard focus on the same control.
    const prevButtons = [...root.querySelectorAll('button')];
    const focusIdx = prevButtons.indexOf(document.activeElement);

    const { filter } = store.state;
    const books = store.books();
    const allActive = !filter.favorites && filter.books.length === 0;

    const row = ({ label, count, active, onclick, cls = '' }) => {
      const btn = el(
        'button',
        { class: `sheet-row ${active ? 'is-selected' : ''} ${cls}`, type: 'button', onclick },
        el('span', { class: 'sheet-row-label' }, label),
        el('span', { class: 'sheet-row-count' }, String(count)),
        el('span', { class: 'sheet-row-check', html: active ? icons.check : '' })
      );
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      return btn;
    };

    const sheet = el(
      'div',
      { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Filter highlights' },
      el(
        'header',
        { class: 'sheet-head' },
        el('h2', { class: 'sheet-title' }, 'Show'),
        el('button', {
          class: 'icon-btn',
          type: 'button',
          'aria-label': 'Close filter',
          html: icons.close,
          onclick: close,
        })
      ),
      row({
        label: 'All highlights',
        count: store.visibleCount(),
        active: allActive,
        onclick: () => store.setFilter({ books: [], favorites: false }),
      }),
      row({
        label: 'Favorites',
        count: store.favoritesCount(),
        active: filter.favorites,
        onclick: () =>
          store.setFilter({ ...filter, favorites: !filter.favorites }),
      }),
      el('div', { class: 'sheet-divider', 'aria-hidden': 'true' }),
      books.map((b) =>
        row({
          label: b.title,
          count: b.count,
          active: filter.books.includes(b.key),
          onclick: () => {
            const books2 = filter.books.includes(b.key)
              ? filter.books.filter((k) => k !== b.key)
              : [...filter.books, b.key];
            store.setFilter({ ...filter, books: books2 });
          },
        })
      )
    );

    root.textContent = '';
    root.append(
      el('div', { class: 'sheet-overlay', onclick: (e) => {
        if (e.target.classList.contains('sheet-overlay')) close();
      } }, sheet)
    );
    if (focusIdx >= 0) {
      const buttons = [...root.querySelectorAll('button')];
      (buttons[focusIdx] || buttons[0])?.focus();
    }
  };

  const unsubscribe = store.subscribe(() => {
    // Keep the sheet in sync while it is open; drop the listener once closed.
    if (!root.firstChild) unsubscribe();
    else render();
  });
  render();
  root.querySelector('.sheet button')?.focus();
}
