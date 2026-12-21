// Toast: a short message in the corner after an action, such as toast('Haber kaydedildi.'). One at a time; it never
// takes the focus. #toast is a live region outside <main>, so a toast survives a page change and is read aloud.

import {node} from './dom.js';

const region = document.querySelector('#toast');
const DURATION = 4000;
let hide = () => {};

// `action` is an optional button: {label, run}. An error stays until the reader closes it.
export function toast(message, {action, error = false} = {}) {
  hide();
  const box = node('div', null, 'toast' + (error ? ' error' : ''));
  let timer = 0;
  let origin = null;  // Where the focus came from, to give it back when the toast closes under it.
  const close = () => {
    clearTimeout(timer);
    const focused = box.contains(document.activeElement);
    box.remove();
    if (focused) origin?.focus();
  };
  const wait = () => {
    clearTimeout(timer);
    if (!error) timer = setTimeout(close, DURATION);
  };
  box.append(node('p', message));
  if (action) {
    const button = node('button', action.label, 'link-button');
    button.type = 'button';
    button.onclick = () => {
      close();
      action.run();
    };
    box.append(button);
    // The action belongs to the page it was offered on.
    window.addEventListener('hashchange', close, {once: true});
  }
  const dismiss = node('button', '×', 'link-button');
  dismiss.type = 'button';
  dismiss.setAttribute('aria-label', 'Bildirimi kapat');
  dismiss.onclick = close;
  box.append(dismiss);
  // Nobody has to race the timer to read the message or reach a button.
  box.addEventListener('pointerenter', () => clearTimeout(timer));
  box.addEventListener('pointerleave', wait);
  box.addEventListener('focusin', (event) => {
    clearTimeout(timer);
    if (event.relatedTarget && !box.contains(event.relatedTarget)) origin = event.relatedTarget;
  });
  box.addEventListener('focusout', wait);
  region.append(box);
  hide = close;
  wait();
}
