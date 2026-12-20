// Masthead: account links, category menu, and the date and edition labels above the page.

import {api} from './api.js';
import {content, link, node, status} from './dom.js';
import {navigate} from './navigation.js';
import {categories, setUser, user} from './session.js';

const dateLabel = document.querySelector('#paper-date');
const editionLabel = document.querySelector('#edition-label');
const account = document.querySelector('#account');
const menu = document.querySelector('#categories');

export function masthead(route, category, editionId) {
  account.replaceChildren();
  const items = user
    ? [['Gazetem', 'gazete'], ['Arşiv', 'arsiv'], ['Kaydedilenler', 'kaydedilenler'], ['İlgi alanlarım', 'tercihler']]
    : [['Giriş yap', 'giris'], ['Kayıt ol', 'kayit']];
  items.forEach(([label, slug]) => {
    const item = link(label, '#' + slug);
    if (slug === route) item.setAttribute('aria-current', 'page');
    account.append(item);
  });
  if (user) {
    const logout = node('button', 'Çıkış', 'link-button');
    logout.onclick = async () => {
      try {
        await api('/auth/logout', {method: 'POST'});
        setUser(null);
        navigate('#gazete');
      } catch (error) {
        content.prepend(status(error.message, true));
      }
    };
    account.append(logout);
  }
  menu.replaceChildren();
  for (const [slug, label] of Object.entries({'': 'Ön Sayfa', ...categories})) {
    const front = editionId ? '#sayi/' + editionId : '#gazete';
    const categoryPath = '#kategori/' + slug + (editionId ? '/' + editionId : '');
    const item = link(label, slug ? categoryPath : front);
    if (slug === category || (!slug && ['gazete', 'sayi'].includes(route))) {
      item.setAttribute('aria-current', 'page');
    }
    menu.append(item);
  }
  // On small screens both menus scroll sideways: bring the current page into view.
  for (const strip of [account, menu]) {
    const current = strip.querySelector('[aria-current]');
    if (current) strip.scrollLeft = current.offsetLeft - (strip.clientWidth - current.offsetWidth) / 2;
  }
}

export function setEditionLabels(date, edition) {
  dateLabel.textContent = date;
  editionLabel.textContent = edition;
}
