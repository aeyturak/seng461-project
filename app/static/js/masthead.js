// Masthead: account links, category menu, and the date and edition labels above the page.

import {api} from './api.js';
import {dateText, link, node, today, whileBusy} from './dom.js';
import {confirmLeave, navigate, setUnsaved} from './navigation.js';
import {categories, setUser, user} from './session.js';
import {toast} from './toast.js';

const dateLabel = document.querySelector('#paper-date');
const editionLabel = document.querySelector('#edition-label');
const account = document.querySelector('#account');
const menu = document.querySelector('#categories');

// Both menus scroll sideways when they do not fit. Fade the edge that hides more items (.strip in paper.css).
function fadeEdges(strip) {
  strip.classList.toggle('more-before', strip.scrollLeft > 1);
  strip.classList.toggle('more-after', strip.scrollWidth - strip.clientWidth - strip.scrollLeft > 1);
}

function showCurrent(strip) {
  const current = strip.querySelector('[aria-current]');
  if (current) strip.scrollLeft += current.getBoundingClientRect().left - strip.getBoundingClientRect().left -
    (strip.clientWidth - current.offsetWidth) / 2;
  fadeEdges(strip);
}

for (const strip of [account, menu]) {
  strip.addEventListener('scroll', () => fadeEdges(strip), {passive: true});
  new ResizeObserver(() => showCurrent(strip)).observe(strip);
}

// `page` is the hash of the page on screen. With an `editionId` the category menu stays in that edition.
export function masthead(page, editionId) {
  account.replaceChildren();
  const items = user
    ? [['Gazetem', 'gazete'], ['Arşiv', 'arsiv'], ['Kaydedilenler', 'kaydedilenler'], ['İlgi alanlarım', 'tercihler']]
    : [['Giriş yap', 'giris'], ['Kayıt ol', 'kayit']];
  account.append(...items.map(([label, slug]) => link(label, '#' + slug)));
  if (user) {
    const logout = node('button', 'Çıkış', 'link-button');
    logout.onclick = () => confirmLeave() && whileBusy(logout, async () => {
      try {
        await api('/auth/logout', {method: 'POST'});
        setUnsaved(null);  // Already asked.
        setUser(null);
        navigate('#gazete');
        toast('Çıkış yapıldı.');
      } catch (error) {
        toast(error.message, {error: true});
      }
    });
    const email = node('span', user.email, 'account-email');
    email.title = user.email;
    account.append(email, logout);
  }
  menu.replaceChildren();
  for (const [slug, label] of Object.entries({'': 'Ön Sayfa', ...categories})) {
    const front = editionId ? '#sayi/' + editionId : '#gazete';
    const categoryPath = '#kategori/' + slug + (editionId ? '/' + editionId : '');
    menu.append(link(label, slug ? categoryPath : front));
  }
  markCurrent('page', page);
}

// Marks at most one link in each menu, found by its hash: 'page' for the page on screen, 'true' for a section it
// belongs to, such as the category of a story. The router adds the sections when the page has loaded, because they
// are not known before.
export function markCurrent(value, ...hashes) {
  for (const strip of [account, menu]) {
    const item = [...strip.querySelectorAll('a')].find(({hash}) => hashes.includes(hash));
    if (item && !strip.querySelector('[aria-current]')) item.setAttribute('aria-current', value);
    showCurrent(strip);
  }
}

// The date and the line under the title. A page that belongs to no edition shows today's date.
export function labelEdition(edition) {
  dateLabel.textContent = dateText(edition?.date ?? today());
  editionLabel.textContent = (edition?.demo ? 'Demo haberleri' : 'Kişisel gazeteniz') +
    (edition?.version > 1 ? ' · ' + edition.version + '. sürüm' : '');
}
