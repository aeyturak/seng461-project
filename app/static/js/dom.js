// DOM builders, status messages and date formatting shared by every view.

export const content = document.querySelector('#content');
const dateFormat = new Intl.DateTimeFormat('tr-TR', {dateStyle: 'full', timeZone: 'Europe/Istanbul'});
export const timestampFormat = new Intl.DateTimeFormat('tr-TR', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Istanbul'
});

export function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text != null) element.textContent = text;
  if (className) element.className = className;
  return element;
}

export function link(label, href, external = false) {
  const anchor = node('a', label);
  anchor.href = href;
  if (external) {
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
  }
  return anchor;
}

export function dateText(value) {
  return dateFormat.format(new Date(value + 'T12:00:00+03:00'));
}

// An error also gets an icon and a bar (paper.css), so it does not differ from other messages by colour alone.
export function setStatus(element, text, error = false) {
  element.textContent = text;
  element.classList.toggle('error', error);
}

export function status(text, alert = false) {
  const element = node('p', null, 'status');
  element.setAttribute('role', alert ? 'alert' : 'status');
  setStatus(element, text, alert);
  return element;
}

// Runs `task` while the button is disabled, so a double click sends one request.
export async function whileBusy(button, task) {
  const focused = document.activeElement === button;
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  try {
    return await task();
  } finally {
    button.disabled = false;
    button.removeAttribute('aria-busy');
    // Browsers drop the focus of a disabled button; give it back unless the reader has moved on.
    if (focused && document.activeElement === document.body) button.focus({preventScroll: true});
  }
}

// Sends a form with `send`, one request at a time.
export function onSubmit(form, button, send) {
  form.onsubmit = (event) => {
    event.preventDefault();
    whileBusy(button, send);
  };
}

// A link that looks like a button, on its own line.
export function actionLink(label, href) {
  const line = node('div', null, 'actions');
  const anchor = link(label, href);
  anchor.className = 'button';
  line.append(anchor);
  return line;
}

// An empty page or section: what is missing, and one thing to do about it.
export function emptyState(text, action) {
  const block = node('div', null, 'empty');
  block.append(node('p', text), action);
  return block;
}

export function renderSource(source, label = source.publisher) {
  try {
    const url = new URL(source.url, location.origin);
    if (['http:', 'https:'].includes(url.protocol)) return link(label, url.href, true);
  } catch {
    // Keep the source title readable if its URL is malformed.
  }
  return node('span', label);
}

export function documentView(title) {
  const view = node('section', null, 'document');
  view.append(node('h1', title));
  return view;
}

export function inputField(label, options) {
  const field = node('label', label);
  const input = node('input');
  Object.assign(input, options);
  field.append(input);
  return [field, input];
}
