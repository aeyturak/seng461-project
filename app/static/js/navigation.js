// Hash navigation for views, and the page to return to after login.

let rerender = () => {};
export let returnRoute = '#gazete';

export function setRenderer(renderer) {
  rerender = renderer;
}

export function setReturnRoute(hash) {
  returnRoute = hash;
}

// Renders again when the target hash is already current, without importing the router.
export function navigate(hash) {
  if (location.hash === hash) rerender();
  else location.hash = hash;
}
