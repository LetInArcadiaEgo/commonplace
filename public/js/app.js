// Commonplace bootstrap: store, theme, hash router, first-run redirect,
// and the localhost-only test seam.
import { createStore } from './store.js';
import { renderQuote } from './ui/quote.js';
import { renderLibrary, renderBook } from './ui/library.js';
import { renderImport } from './ui/importer.js';
import { renderSettings } from './ui/settings.js';
import { renderOnboarding } from './ui/onboarding.js';

const store = createStore();
const app = document.getElementById('app');
let lastHash = null;

function applyTheme() {
  const { theme } = store.state;
  if (theme === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', theme);
}

function route() {
  const hash = location.hash || '#/';
  if (!store.state.onboarded && hash !== '#/onboarding') {
    location.hash = '#/onboarding';
    return;
  }
  if (store.state.onboarded && hash === '#/onboarding') {
    location.hash = '#/';
    return;
  }

  // Distinguish navigation from in-place state changes: only navigation
  // closes overlays, resets scroll, and moves focus.
  const navigated = hash !== lastHash;
  lastHash = hash;
  const scrollY = window.scrollY;
  if (navigated) document.getElementById('sheet-root').textContent = '';

  app.textContent = '';
  const bookMatch = hash.match(/^#\/book\/(.+)$/);
  if (hash === '#/onboarding') renderOnboarding(app, store);
  else if (hash === '#/library') renderLibrary(app, store);
  else if (bookMatch) renderBook(app, store, bookMatch[1]);
  else if (hash === '#/import') renderImport(app, store);
  else if (hash === '#/settings') renderSettings(app, store);
  else renderQuote(app, store);

  if (navigated) {
    // Move focus to the fresh screen for keyboard/VoiceOver users.
    const screen = app.querySelector('.screen');
    if (screen) {
      screen.setAttribute('tabindex', '-1');
      screen.focus({ preventScroll: true });
    }
    window.scrollTo(0, 0);
  } else {
    window.scrollTo(0, scrollY);
  }
}

store.subscribe(() => {
  applyTheme();
  route();
});
window.addEventListener('hashchange', route);

// Test seam: only on local dev servers, never meaningful in production.
if (['localhost', '127.0.0.1'].includes(location.hostname)) {
  window.__seedForTests = async (json) => {
    const data = typeof json === 'string' ? JSON.parse(json) : json;
    await store.seed(data);
    return store.state.highlights.length;
  };
}

store.init();
