// Import screen: file picker, desktop drag-and-drop, and a paste fallback.
// Shows the merge report and nudges a backup export after success.
import { el, icons } from './dom.js';
import { showToast } from './toast.js';
import { downloadBackup } from './settings.js';
import { isStandalone, isIOS } from './platform.js';

function reportCard(report) {
  const parts = [
    `+${report.newCount} new`,
    `${report.mergedCount} merged`,
    `${report.clippingLimitCount} clipping-limit skipped`,
  ];
  return el(
    'div',
    { class: 'card report-card' },
    el('p', { class: 'report-line' }, parts.join(' · ')),
    report.perBook.length > 0 &&
      el(
        'ul',
        { class: 'report-books' },
        report.perBook.map((b) =>
          el('li', {}, `${b.title} — ${b.added} added`)
        )
      ),
    report.unrecognized > 0 &&
      el('p', { class: 'report-note' },
        `${report.unrecognized} entr${report.unrecognized === 1 ? 'y' : 'ies'} not recognized (kept out of the way).`),
    report.newCount === 0 && report.mergedCount === 0 &&
      el('p', { class: 'report-note' }, 'Everything in that file was already here.')
  );
}

export function renderImport(container, store) {
  const results = el('div', { class: 'import-results' });

  async function handleText(text, sourceLabel) {
    try {
      const report = await store.importText(text);
      // importText emits, which re-renders this screen — find the live
      // results container, not the detached one from the previous render.
      const target = document.querySelector('.import-results') || results;
      target.textContent = '';
      target.append(
        reportCard(report),
        el(
          'div',
          { class: 'card nudge-card' },
          el('p', {}, 'Good habit: export a backup now — it takes one tap.'),
          el('button', {
            class: 'btn btn-secondary',
            type: 'button',
            onclick: () => downloadBackup(store),
          }, 'Export backup')
        )
      );
      target.scrollIntoView({ block: 'nearest' });
      if (report.newCount > 0) {
        document.dispatchEvent(new CustomEvent('commonplace:imported'));
      }
    } catch (err) {
      showToast(`Import failed: ${err.message}`);
      console.error(`import from ${sourceLabel} failed`, err);
    }
  }

  const fileInput = el('input', {
    type: 'file',
    accept: '.txt,text/plain',
    id: 'import-file',
    class: 'file-input',
    onchange: async (e) => {
      const file = e.target.files[0];
      if (file) handleText(await file.text(), file.name);
      e.target.value = '';
    },
  });

  const dropZone = el(
    'label',
    { class: 'drop-zone', for: 'import-file' },
    el('span', { class: 'drop-icon', html: icons.importArrow, 'aria-hidden': 'true' }),
    el('span', { class: 'drop-title' }, 'Choose My Clippings.txt'),
    el('span', { class: 'drop-sub' }, 'or drop it here'),
    fileInput
  );
  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('is-drag');
  });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('is-drag'));
  dropZone.addEventListener('drop', async (e) => {
    e.preventDefault();
    dropZone.classList.remove('is-drag');
    const file = e.dataTransfer.files[0];
    if (file) handleText(await file.text(), file.name);
  });

  const pasteArea = el('textarea', {
    class: 'paste-area',
    rows: '5',
    placeholder: 'Or paste the contents of My Clippings.txt here',
    'aria-label': 'Paste clippings text',
  });

  // Importing from a browser tab on iOS is soft-warned, never blocked:
  // the installed app has separate storage, so data imported here
  // would not appear there.
  const tabWarning =
    isIOS() && !isStandalone()
      ? el(
          'div',
          { class: 'card warn-card' },
          el('p', {},
            'You’re in a browser tab. The installed app keeps its own separate storage — highlights imported here won’t appear in it. Open Commonplace from your home screen and import there.')
        )
      : null;

  container.append(
    el(
      'section',
      { class: 'screen import-screen' },
      el(
        'header',
        { class: 'topbar' },
        el('a', { class: 'icon-btn', href: '#/', 'aria-label': 'Back', html: icons.back }),
        el('h1', { class: 'screen-title' }, 'Import')
      ),
      el(
        'div',
        { class: 'screen-body' },
        tabWarning,
        dropZone,
        el(
          'div',
          { class: 'paste-wrap' },
          pasteArea,
          el('button', {
            class: 'btn btn-secondary',
            type: 'button',
            onclick: () => {
              if (pasteArea.value.trim()) handleText(pasteArea.value, 'pasted text');
            },
          }, 'Import pasted text')
        ),
        results
      )
    )
  );
}
