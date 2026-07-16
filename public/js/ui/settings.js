// Settings: theme, backup export/restore, storage usage, about.
import { el, icons } from './dom.js';
import { showToast } from './toast.js';

export async function downloadBackup(store) {
  const envelope = store.exportEnvelope();
  const stamp = envelope.exportedAt.slice(0, 10).replaceAll('-', '');
  const name = `commonplace-backup-${stamp}.json`;
  const blob = new Blob([JSON.stringify(envelope, null, 2)], {
    type: 'application/json',
  });
  const file = new File([blob], name, { type: 'application/json' });
  // On iOS the share sheet is the reliable way to land a file somewhere
  // useful (Files, iCloud, AirDrop); the anchor download is the fallback.
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch {
      /* cancelled — fall through to download */
    }
  }
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast('Backup exported');
}

export function renderSettings(container, store) {
  const { state } = store;

  const themeButton = (value, label) => {
    const active = state.theme === value;
    const b = el('button', {
      class: `seg-btn ${active ? 'is-selected' : ''}`,
      type: 'button',
      onclick: () => store.setTheme(value),
    }, label);
    b.setAttribute('aria-pressed', active ? 'true' : 'false');
    return b;
  };

  const restoreInput = el('input', {
    type: 'file',
    accept: '.json,application/json',
    class: 'file-input',
    id: 'restore-file',
    onchange: async (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        const count = await store.restoreEnvelope(await file.text());
        showToast(`Restored ${count} highlights`);
      } catch (err) {
        showToast(err.message);
      }
    },
  });

  const storageLine = el('p', { class: 'settings-note' }, 'Measuring storage…');
  if (navigator.storage?.estimate) {
    navigator.storage.estimate().then(({ usage = 0, quota = 0 }) => {
      const mb = (n) => (n / 1048576).toFixed(1);
      storageLine.textContent =
        `Using ${mb(usage)} MB of ${Math.round(quota / 1048576)} MB available.`;
    }).catch(() => {
      storageLine.textContent = 'Storage usage unavailable.';
    });
  } else {
    storageLine.textContent = 'Storage usage unavailable.';
  }

  const persistedLine =
    state.persisted === null
      ? 'Persistent storage: will be requested after your first import.'
      : state.persisted
        ? 'Persistent storage: granted — iOS will not evict this data.'
        : 'Persistent storage: not granted. Keep exporting backups.';

  container.append(
    el(
      'section',
      { class: 'screen settings-screen' },
      el(
        'header',
        { class: 'topbar' },
        el('a', { class: 'icon-btn', href: '#/', 'aria-label': 'Back', html: icons.back }),
        el('h1', { class: 'screen-title' }, 'Settings')
      ),
      el(
        'div',
        { class: 'screen-body' },
        el('h2', { class: 'settings-heading' }, 'Appearance'),
        el('div', { class: 'seg', role: 'group', 'aria-label': 'Theme' },
          themeButton('auto', 'Auto'),
          themeButton('light', 'Light'),
          themeButton('dark', 'Dark')),

        el('h2', { class: 'settings-heading' }, 'Backup'),
        el('div', { class: 'settings-actions' },
          el('button', {
            class: 'btn btn-primary', type: 'button',
            onclick: () => downloadBackup(store),
          }, 'Export backup'),
          el('label', { class: 'btn btn-secondary', for: 'restore-file' },
            'Restore backup', restoreInput)),
        el('p', { class: 'settings-note' },
          'The backup holds every highlight plus your favorites, hidden flags, and preferences. Export one after each import.'),

        el('h2', { class: 'settings-heading' }, 'Storage'),
        storageLine,
        el('p', { class: 'settings-note' }, persistedLine),

        el('h2', { class: 'settings-heading' }, 'About'),
        el('p', { class: 'settings-note' },
          'Commonplace resurfaces your Kindle highlights as random quotes. Everything lives on this device — no accounts, no servers, no tracking. Named for the commonplace book: the old practice of copying memorable passages into a personal volume.')
      )
    )
  );
}
