// Library: book list with counts, book detail in reading order, and a
// case- and diacritic-insensitive search across all highlight text.
import { el, icons, iconButton } from './dom.js';
import { showToast } from './toast.js';

function header(title, { backTo = '#/', trailing = [] } = {}) {
  return el(
    'header',
    { class: 'topbar' },
    el('a', {
      class: 'icon-btn',
      href: backTo,
      'aria-label': 'Back',
      html: icons.back,
    }),
    el('h1', { class: 'screen-title' }, title),
    el('div', { class: 'topbar-trailing' }, trailing)
  );
}

export function renderLibrary(container, store) {
  const books = store.books();

  const results = el('div', { class: 'search-results' });
  const list = el(
    'div',
    { class: 'book-list' },
    books.length === 0
      ? el(
          'div',
          { class: 'empty-state' },
          el('p', { class: 'empty-title' },
            'No highlights yet — import your My Clippings.txt.'),
          el('a', { class: 'btn btn-primary', href: '#/import' }, 'Import highlights')
        )
      : books.map((b) =>
          el(
            'a',
            { class: 'book-row', href: `#/book/${encodeURIComponent(b.key)}` },
            el('span', { class: 'book-row-icon', html: icons.book, 'aria-hidden': 'true' }),
            el(
              'span',
              { class: 'book-row-text' },
              el('span', { class: 'book-row-title' }, b.title),
              b.author && el('span', { class: 'book-row-author' }, b.author)
            ),
            el('span', { class: 'book-row-count' }, String(b.count))
          )
        )
  );

  const runSearch = (q) => {
    results.textContent = '';
    const query = q.trim();
    if (!query) {
      list.hidden = false;
      return;
    }
    list.hidden = true;
    const hits = store.search(query);
    if (hits.length === 0) {
      results.append(
        el('p', { class: 'search-empty' }, `Nothing found for “${query}”.`)
      );
      return;
    }
    results.append(
      el('p', { class: 'search-count' }, `${hits.length} match${hits.length === 1 ? '' : 'es'}`),
      ...hits.map((h) =>
        el(
          'div',
          { class: 'hit-row' },
          el('p', { class: 'hit-text' }, h.text),
          el('p', { class: 'hit-meta' },
            h.author ? `${h.title} — ${h.author}` : h.title)
        )
      )
    );
  };

  const searchBox = el('input', {
    class: 'search-input',
    type: 'search',
    placeholder: 'Search all highlights',
    'aria-label': 'Search all highlights',
    oninput: (e) => runSearch(e.target.value),
  });

  container.append(
    el(
      'section',
      { class: 'screen library-screen' },
      header('Library', {
        trailing: [
          el('a', {
            class: 'icon-btn',
            href: '#/import',
            'aria-label': 'Import',
            html: icons.importArrow,
          }),
          el('a', {
            class: 'icon-btn',
            href: '#/settings',
            'aria-label': 'Settings',
            html: icons.gear,
          }),
        ],
      }),
      el('div', { class: 'screen-body' },
        el('div', { class: 'search-wrap' }, searchBox),
        list,
        results)
    )
  );
}

export function renderBook(container, store, key) {
  const items = store.bookHighlights(decodeURIComponent(key));
  if (items.length === 0) {
    location.hash = '#/library';
    return;
  }
  const { title, author } = items[0];

  const rows = items.map((h) => {
    const starBtn = el('button', {
      class: `mini-btn ${h.favorite ? 'is-starred' : ''}`,
      type: 'button',
      'aria-label': h.favorite ? 'Remove from favorites' : 'Add to favorites',
      'aria-pressed': h.favorite ? 'true' : 'false',
      html: icons.star,
      onclick: () => store.toggleFavorite(h.id),
    });
    const hideBtn = el('button', {
      class: 'mini-btn',
      type: 'button',
      'aria-label': h.hidden ? 'Unhide this highlight' : 'Hide this highlight',
      html: h.hidden ? icons.check : icons.hide,
      onclick: () => {
        // Capture intent before setHidden mutates h.hidden synchronously.
        const hiding = !h.hidden;
        store.setHidden(h.id, hiding);
        if (hiding) {
          showToast('Hidden', {
            action: { label: 'Undo', fn: () => store.setHidden(h.id, false) },
          });
        }
      },
    });
    return el(
      'article',
      { class: `passage ${h.hidden ? 'is-hidden' : ''}` },
      el('p', { class: 'passage-text' }, h.text),
      el(
        'div',
        { class: 'passage-meta' },
        el('span', { class: 'passage-loc' },
          (h.page ? `p. ${h.page} · ` : '') +
            (h.location.start === h.location.end
              ? `loc ${h.location.start}`
              : `loc ${h.location.start}–${h.location.end}`) +
            (h.hidden ? ' · hidden' : '')),
        el('span', { class: 'passage-actions' }, starBtn, hideBtn)
      )
    );
  });

  container.append(
    el(
      'section',
      { class: 'screen book-screen' },
      header(title, { backTo: '#/library' }),
      el('div', { class: 'screen-body' },
        author && el('p', { class: 'book-author' }, author),
        rows)
    )
  );
}
