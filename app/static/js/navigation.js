// Hash navigation for views, the page to return to after login, the scroll position and the origin of each history
// entry, and the question before a page with unsaved changes closes.

import {link} from './dom.js';

let rerender = () => {};
let loading = false;
let entry = null;  // The history entry on screen, by the number kept in its state.
let address = null;  // The hash of that entry.
let left = null;  // The hash of the page before it on screen.
let unsaved = null;  // Set by a form: says whether it has changes that leaving would lose.
let wayBack = 0;  // While returning to that form through the history: 1 forward, -1 back.
const positions = new Map();
const origins = new Map();  // Entry → the hash of the page that led to it.
export let returnRoute = '#gazete';

export function setRenderer(renderer) {
  rerender = renderer;
}

export function setReturnRoute(hash) {
  returnRoute = hash;
}

// Renders again when the target hash is already current, without importing the router.
export function navigate(hash) {
  if (location.hash === hash) {
    history.replaceState(null, '');  // Counts as a new page, so it starts at the top.
    rerender();
  } else {
    location.hash = hash;
  }
}

// Back and Forward return to the scroll position of that page; a new page starts at the top. The browser's own
// restoration runs before the view has loaded, so it is switched off.
history.scrollRestoration = 'manual';

export function startLoading() {
  // While a view loads the page is short, so its scroll position means nothing.
  if (!loading) positions.set(entry, scrollY);
  loading = true;
  unsaved = null;
  if (!history.state) {
    history.replaceState(Date.now(), '');
    origins.set(history.state, address);
    scrollTo(0, 0);
  }
  entry = history.state;
  left = address;
  address = location.hash;
}

// When the reader is back on an earlier page, returns the hash of the page they came back from.
export function finishLoading() {
  loading = false;
  if (!positions.has(entry)) return null;
  scrollTo(0, positions.get(entry));
  return left;
}

// A link back to the list from which the reader opened this page. It goes back in the history, so the list is at the
// same scroll position. After a reload or a direct visit the page before is unknown, and the link opens `fallback`.
export function backLink(fallback) {
  const origin = origins.get(entry);
  const known = origin != null && /^(#(gazete|sayi|kategori|kaydedilenler)(\/.*)?)?$/.test(origin);
  const target = known ? origin || '#gazete' : fallback;
  const anchor = link(target === '#kaydedilenler' ? 'Kaydedilenlere dön' : 'Gazeteye dön', target);
  if (known) anchor.onclick = (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;  // Opens in a new tab or window.
    event.preventDefault();
    history.back();
  };
  return anchor;
}

export function setUnsaved(check) {
  unsaved = check;
}

export function confirmLeave() {
  return !unsaved?.() || confirm('Kaydedilmemiş değişiklikleriniz var. Sayfadan ayrılırsanız kaybolurlar. ' +
    'Yine de ayrılmak istiyor musunuz?');
}

// Runs on every hashchange, when the address has already changed. If the reader stays, the history goes back to the
// entry of the form. Its number is the time at which the entry was first shown, and a new link has none yet: so a
// smaller number means that the reader went back.
export function mayLeave() {
  if (wayBack && history.state === entry) {
    wayBack = 0;
    return false;
  }
  if (!wayBack) {
    if (confirmLeave()) return true;
    wayBack = history.state && history.state < entry ? 1 : -1;
  }
  history.go(wayBack);
  return false;
}

window.addEventListener('beforeunload', (event) => {
  if (unsaved?.()) event.preventDefault();
});
