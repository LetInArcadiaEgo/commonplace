// First-run onboarding, three steps. Step 1 is install-first because an
// installed iOS PWA has storage separate from the Safari tab — importing
// in the tab strands the data (build prompt, Appendix A).
import { el, icons } from './dom.js';
import { isStandalone } from './platform.js';

export function renderOnboarding(container, store) {
  let step = 0;

  const render = () => {
    container.textContent = '';

    const dots = el(
      'div',
      { class: 'onboard-dots', 'aria-hidden': 'true' },
      [0, 1, 2].map((i) =>
        el('span', { class: `dot ${i === step ? 'is-current' : ''}` })
      )
    );

    let body;
    if (step === 0) {
      body = isStandalone()
        ? el(
            'div',
            { class: 'onboard-body' },
            el('h1', { class: 'onboard-title' }, 'Welcome to Commonplace'),
            el('p', {}, 'You’re running the installed app — exactly right. Your highlights will live here, on this device, offline.'),
            el('button', {
              class: 'btn btn-primary', type: 'button',
              onclick: () => { step = 1; render(); },
            }, 'Continue')
          )
        : el(
            'div',
            { class: 'onboard-body' },
            el('h1', { class: 'onboard-title' }, 'First, install the app'),
            el('p', {},
              'This matters: the installed app keeps its own separate storage on iOS. Highlights imported in a browser tab won’t appear in it — so install first, then import inside the app.'),
            el(
              'ol',
              { class: 'onboard-steps' },
              el('li', {},
                'Tap the share button ',
                el('span', { class: 'inline-glyph', html: icons.iosShare, 'aria-label': 'share icon' }),
                ' in Safari’s toolbar'),
              el('li', {}, 'Scroll and choose “Add to Home Screen”'),
              el('li', {}, 'Open Commonplace from its new icon')
            ),
            el('p', { class: 'onboard-fineprint' },
              'Installed apps are also exempt from Safari’s 7-day storage cleanup — your collection stays put.'),
            el('button', {
              class: 'btn btn-secondary', type: 'button',
              onclick: () => { step = 1; render(); },
            }, 'Continue in the browser anyway')
          );
    } else if (step === 1) {
      body = el(
        'div',
        { class: 'onboard-body' },
        el('h1', { class: 'onboard-title' }, 'Bring in your highlights'),
        el('p', {},
          'Every highlight you make on the Kindle lives in one file: My Clippings.txt.'),
        el(
          'ol',
          { class: 'onboard-steps' },
          el('li', {}, 'Plug the Kindle into your Mac'),
          el('li', {}, 'Copy documents/My Clippings.txt'),
          el('li', {}, 'AirDrop it to this phone'),
          el('li', {}, 'Import it here')
        ),
        el('p', { class: 'onboard-fineprint' },
          'Re-importing is always safe — the app recognizes what it already has.'),
        el('button', {
          class: 'btn btn-primary', type: 'button',
          onclick: () => { step = 2; render(); },
        }, 'Continue')
      );
    } else {
      body = el(
        'div',
        { class: 'onboard-body' },
        el('h1', { class: 'onboard-title' }, 'One good habit'),
        el('p', {},
          'After each import, export a backup — one tap in Settings. It saves your favorites and hidden flags too, and restores everything if this device ever loses the data.'),
        el('button', {
          class: 'btn btn-primary', type: 'button',
          onclick: async () => {
            await store.completeOnboarding();
            location.hash = store.state.highlights.length ? '#/' : '#/import';
          },
        }, 'Start reading')
      );
    }

    container.append(
      el('section', { class: 'screen onboard-screen' },
        el('div', { class: 'onboard-wordmark' }, 'Commonplace'),
        body,
        dots)
    );
  };

  render();
}
