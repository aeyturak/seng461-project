// Hash navigation for views; renders again when the target hash is already current, without importing the router.

let rerender = () => {};

export function setRenderer(renderer) {
  rerender = renderer;
}

export function navigate(hash) {
  if (location.hash === hash) rerender();
  else location.hash = hash;
}
