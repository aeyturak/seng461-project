// Hash navigation for views, the page to return to after login, and the scroll position of each history entry.

let rerender = () => {};
let loading = false;
let entry = null;  // The history entry on screen, by the number kept in its state.
const positions = new Map();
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
  if (!history.state) {
    history.replaceState(Date.now(), '');
    scrollTo(0, 0);
  }
  entry = history.state;
}

export function finishLoading() {
  if (positions.has(entry)) scrollTo(0, positions.get(entry));
  loading = false;
}
