// DOM builders, status messages and date formatting shared by every view.

export const content = document.querySelector('#content');
const dateFormat = new Intl.DateTimeFormat('tr-TR', {dateStyle: 'full', timeZone: 'Europe/Istanbul'});
const timestampFormat = new Intl.DateTimeFormat('tr-TR', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Istanbul'
});
const dayFormat = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Istanbul'});  // 2026-12-21
const agoFormat = new Intl.RelativeTimeFormat('tr', {numeric: 'auto'});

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
    const mark = node('span', '\u00a0↗\ufe0e');  // Stays on the line of the last word, and is not drawn as an emoji.
    mark.setAttribute('aria-hidden', 'true');
    anchor.append(mark, node('span', ' (yeni sekmede açılır)', 'visually-hidden'));
  }
  return anchor;
}

export function dateText(value) {
  return dateFormat.format(new Date(value + 'T12:00:00+03:00'));
}

export const today = () => dayFormat.format();

// Readers know an edition by its date. The version is only worth a word when that day has several.
export function editionName({date, version}, several = version > 1) {
  return dateText(date) + (several ? ' · ' + version + '. sürüm' : '');
}

// "2 saat önce" within the last week. Older times, and times that are still to come, are written as a date.
function ago(date) {
  const minutes = Math.floor((Date.now() - date) / 60_000);
  const days = (Date.parse(today()) - Date.parse(dayFormat.format(date))) / 86_400_000;
  if (minutes < 0 || days > 6) return timestampFormat.format(date);
  if (minutes < 1) return 'az önce';
  if (minutes < 60) return agoFormat.format(-minutes, 'minute');
  return minutes < 24 * 60 ? agoFormat.format(-Math.floor(minutes / 60), 'hour') : agoFormat.format(-days, 'day');
}

export function timeNode(value, relative = false) {
  const date = new Date(value);
  const full = timestampFormat.format(date);
  const time = node('time', relative ? ago(date) : full);
  time.dateTime = date.toISOString();
  if (relative) time.title = full;
  return time;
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
