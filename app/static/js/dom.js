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

export function status(text, alert = false) {
  const element = node('p', text, 'status');
  element.setAttribute('role', alert ? 'alert' : 'status');
  return element;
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
