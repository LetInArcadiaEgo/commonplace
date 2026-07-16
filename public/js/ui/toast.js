// One toast at a time, bottom of the screen, optional single action.
import { el } from './dom.js';

let timer = null;

export function showToast(message, { action = null, duration = 4000 } = {}) {
  const root = document.getElementById('toast-root');
  root.textContent = '';
  clearTimeout(timer);

  const dismiss = () => {
    root.textContent = '';
    clearTimeout(timer);
  };
  const toast = el(
    'div',
    { class: 'toast', role: 'status' },
    el('span', { class: 'toast-msg' }, message),
    action &&
      el('button', {
        class: 'toast-action',
        type: 'button',
        onclick: () => {
          dismiss();
          action.fn();
        },
      }, action.label)
  );
  root.append(toast);
  timer = setTimeout(dismiss, duration);
  return dismiss;
}
