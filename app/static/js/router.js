// Router: maps the location hash to a page view and renders it into <main>.

import {api} from './api.js';
import {hideChat, setChatEdition} from './chat.js';
import {content, status} from './dom.js';
import {masthead, setEditionLabels} from './masthead.js';
import {setReturnRoute} from './navigation.js';
import {categories, user} from './session.js';
import {archiveView} from './views/archive.js';
import {authView} from './views/auth.js';
import {newspaper} from './views/newspaper.js';
import {preferencesView} from './views/preferences.js';
import {resetConfirmView, resetRequestView} from './views/reset.js';
import {savedView} from './views/saved.js';
import {storyView} from './views/story.js';

const authRoutes = ['giris', 'kayit', 'sifremi-unuttum', 'sifre-yenile'];
let revision = 0;

export async function render() {
  const current = ++revision;
  const [route, first, second] = location.hash.slice(1).split('/');
  if (route === 'content') return;
  if (!['', 'gazete', 'sayi', 'kategori'].includes(route)) setChatEdition(null);
  else hideChat();
  const editionId = route === 'sayi' || route === 'haber' ? first : route === 'kategori' ? second : null;
  masthead(route || 'gazete', route === 'kategori' ? first : undefined, editionId);
  setEditionLabels('Günlük gazete', 'Kişisel gazeteniz');
  if (!authRoutes.includes(route)) setReturnRoute(route ? location.hash : '#gazete');
  content.replaceChildren(status('Yükleniyor…'));
  let view;
  try {
    if (['giris', 'kayit'].includes(route)) view = authView(route === 'kayit');
    else if (route === 'sifremi-unuttum') view = resetRequestView();
    else if (route === 'sifre-yenile') view = resetConfirmView(first);
    else if (!user && (editionId || ['tercihler', 'arsiv', 'kaydedilenler', 'kayitli-haber'].includes(route))) {
      view = authView(false);
    } else if (route === 'tercihler') view = preferencesView(await api('/preferences'));
    else if (route === 'arsiv') view = archiveView(await api('/editions'));
    else if (route === 'kaydedilenler') view = savedView(await api('/saved'));
    else if (route === 'haber' || route === 'demo-haber' || route === 'kayitli-haber') {
      const path = route === 'haber' ? '/editions/' + first + '/stories/' + second :
        route === 'demo-haber' ? '/demo/stories/' + first : '/stories/' + first;
      const story = await api(path);
      if (current !== revision) return;
      view = storyView(story, route === 'haber' ? first : null, route === 'kayitli-haber');
      if (user) api('/articles/' + story.article_id + '/interactions', {
        method: 'POST', body: {action: 'read'}
      }).catch(() => {});
    } else {
      const edition = await api(editionId ? '/editions/' + editionId : user ? '/editions/today' : '/demo');
      if (current !== revision) return;
      view = newspaper(edition, route === 'kategori' && Object.hasOwn(categories, first) ? first : null);
    }
  } catch (error) {
    if (current !== revision) return;
    if (error.status === 401) return;  // api.js has already sent the reader to the login page.
    setChatEdition(null);
    view = status(error.message, true);
  }
  if (current === revision) {
    content.replaceChildren(view);
    content.focus();
  }
}
