// Router: maps the location hash to a page view and renders it into <main>.

import {api, ApiError} from './api.js';
import {hideChat, setChatEdition} from './chat.js';
import {content, editionName} from './dom.js';
import {isCurrent, loadDemoStory, loadEdition, loadEditions, loadToday} from './editions.js';
import {labelEdition, markCurrent, masthead} from './masthead.js';
import {finishLoading, setReturnRoute, startLoading} from './navigation.js';
import {markRead} from './read.js';
import {categories, setCategories, setUser, user} from './session.js';
import {archiveView} from './views/archive.js';
import {authView} from './views/auth.js';
import {newspaper} from './views/newspaper.js';
import {preferencesView} from './views/preferences.js';
import {errorView, notFoundView} from './views/problem.js';
import {resetConfirmView, resetRequestView} from './views/reset.js';
import {savedView} from './views/saved.js';
import {skeleton} from './views/skeleton.js';
import {storyView} from './views/story.js';

const authRoutes = ['giris', 'kayit', 'sifremi-unuttum', 'sifre-yenile'];
const pageStatus = document.querySelector('#page-status');
const plainRoutes = ['', 'gazete', 'tercihler', 'arsiv', 'kaydedilenler', ...authRoutes];
let revision = 0;
let opening = null;
let shown = false;

const isId = (part) => /^\d{1,9}$/.test(part);

function exists(route, first, second) {
  if (route === 'haber') return isId(first) && isId(second);
  if (route === 'kategori') return Object.hasOwn(categories, first) && (!second || isId(second));
  return plainRoutes.includes(route) || ['sayi', 'demo-haber', 'kayitli-haber'].includes(route) && isId(first);
}

// Categories and the session, once per visit. After a failure the next render asks for both again.
function open() {
  opening ??= Promise.all([api('/categories'), api('/preferences').catch((error) => {
    if (error.status === 401) return null;
    throw error;
  })]).then(([labels, profile]) => {
    setCategories(labels);
    setUser(profile);
  }).catch((error) => {
    opening = null;
    throw error;
  });
  return opening;
}

// The first page leaves the focus alone, so Tab starts at the top of the page. After that every new view gets it, on
// its heading or, after going back, on the link that the reader had followed.
function show(view, title) {
  content.replaceChildren(view);
  content.removeAttribute('aria-busy');
  pageStatus.textContent = '';
  const left = finishLoading();
  const heading = content.querySelector('h1');
  document.title = (title ?? heading.textContent) + ' — MyDaily AI';
  if (shown) {
    // The last one: the briefing above the stories may link to the same story as its card.
    const followed = left && [...content.querySelectorAll('a')].findLast((anchor) => anchor.hash === left);
    if (!followed) heading.tabIndex = -1;
    (followed || heading).focus({preventScroll: true});
  }
  shown = true;
}

export async function render() {
  let [route, first, second] = location.hash.slice(1).split('/');
  if (route === 'content') {  // The skip link was used before main.js took it over.
    if (revision) return;
    route = '';
  }
  const current = ++revision;
  startLoading();
  content.setAttribute('aria-busy', 'true');
  pageStatus.textContent = 'Yükleniyor…';  // Outside <main>: screen readers may skip changes in a busy region.
  content.replaceChildren(skeleton(route));
  let view, title;
  try {
    await open();
    if (current !== revision) return;
    if (user && ['giris', 'kayit'].includes(route)) {
      location.replace('#gazete');  // Not navigate(): Back would land on the form again.
      return;
    }
    const known = exists(route, first, second);
    const editionId = !known ? null : route === 'sayi' || route === 'haber' ? first : route === 'kategori' ? second : null;
    if (known && ['', 'gazete', 'sayi', 'kategori'].includes(route)) hideChat();
    else setChatEdition(null);
    const page = route ? location.hash : '#gazete';
    masthead(page, editionId);
    labelEdition(null);
    if (known && !authRoutes.includes(route)) setReturnRoute(page);
    if (!known) view = notFoundView();
    else if (['giris', 'kayit'].includes(route)) view = authView(route === 'kayit');
    else if (route === 'sifremi-unuttum') view = resetRequestView();
    else if (route === 'sifre-yenile') view = resetConfirmView(first);
    else if (!user && (editionId || ['tercihler', 'arsiv', 'kaydedilenler', 'kayitli-haber'].includes(route))) {
      view = authView(false, 'Bu sayfa hesabınıza özel. Görmek için giriş yapın.');
    } else if (route === 'tercihler') view = preferencesView(await api('/preferences'));
    else if (route === 'arsiv') view = archiveView(await loadEditions());
    else if (route === 'kaydedilenler') view = savedView(await api('/saved'));
    else if (route === 'demo-haber' || route === 'kayitli-haber') {
      // Shared demo addresses open without an account. The answer for a reader also says what they saved and liked.
      const story = await (user ? api('/stories/' + first) : loadDemoStory(first));
      if (current !== revision) return;
      const fromSaved = route === 'kayitli-haber' && story.saved;  // Not for a reader who got the address from another.
      labelEdition({demo: story.demo});
      markCurrent('true', '#kategori/' + story.category, fromSaved && '#kaydedilenler');
      view = storyView(story, fromSaved ? '#kaydedilenler' : '#gazete');
      markRead(story);
    } else {
      // An address with an edition in it may lead to an old one, which belongs to the archive.
      const edition = await (editionId ? loadEdition(editionId) : loadToday());
      const latest = !editionId || await isCurrent(edition);
      if (current !== revision) return;
      markCurrent('true', latest ? '#gazete' : '#arsiv');
      if (route === 'haber') {
        // The same object as on the front page, so a story saved here is a saved one there too.
        const story = edition.stories.find(({id}) => id === Number(second));
        if (!story) throw new ApiError('Haber bu sayıda bulunamadı.', 404);
        labelEdition({...edition, demo: story.demo});
        markCurrent('true', '#kategori/' + story.category + '/' + editionId);
        view = storyView(story, '#sayi/' + editionId);
        markRead(story);
      } else {
        view = newspaper(edition, route === 'kategori' ? first : null, latest);
        title = route === 'kategori' ? categories[first] :
          route === 'sayi' ? editionName(edition) : 'Ön Sayfa';
      }
    }
  } catch (error) {
    if (current !== revision) return;
    if (error.status === 401) return;  // api.js has already sent the reader to the login page.
    if (!(error instanceof ApiError)) console.error(error);
    setChatEdition(null);
    view = error.status === 404 ? notFoundView(error.message) : errorView(error, render);
  }
  if (current === revision) show(view, title);
}
