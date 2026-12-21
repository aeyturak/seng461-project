// Front and category pages of an edition: lead story, short news, category sections, the new version button, and a
// notice on an edition that is not the current one.

import {api} from '../api.js';
import {briefingPanel, setChatEdition} from '../chat.js';
import {
  actionLink, documentView, editionName, emptyState, link, node, setStatus, status, today, whileBusy
} from '../dom.js';
import {labelEdition} from '../masthead.js';
import {navigate} from '../navigation.js';
import {categories, user} from '../session.js';
import {toast} from '../toast.js';
import {article, figure, publishers, storyActions, storyMeta, storyTitle, tint} from './cards.js';

// The first stories of an edition are the reader's front page (FRONT_PAGE in app/editions.py). The stories after them
// are only for the category pages.
const frontPage = 24;

// Makes a new version of today's edition. The answer is the current version when no story has changed.
function newVersion(edition) {
  const tools = node('div', null, 'actions');
  const button = node('button', 'Bugün için yeni sürüm oluştur');
  const feedback = status('');
  button.type = 'button';
  button.onclick = () => whileBusy(button, async () => {
    setStatus(feedback, '');
    try {
      const next = await api('/editions/today', {method: 'POST'});
      if (!next.changed) setStatus(feedback, 'Son sürümden beri değişen haber yok.');
      if (button.isConnected && next.id !== edition.id) navigate('#sayi/' + next.id);
      if (next.changed) toast('Yeni sürüm oluşturuldu.');
    } catch (error) {
      setStatus(feedback, error.message, true);
    }
  });
  tools.append(button, feedback);
  return tools;
}

function oldNotice(edition, category) {
  const past = edition.date !== today();
  const notice = node('p', past ? 'Eski bir sayıyı okuyorsunuz: ' + editionName(edition) + '. ' :
    'Bugünün gazetesinin daha yeni bir sürümü var. ', 'notice');
  notice.append(link(past ? 'Bugünün gazetesini aç' : 'Son sürümü aç', category ? '#kategori/' + category : '#gazete'));
  return notice;
}

function emptyEdition(edition, current) {
  const hidden = edition.stories.length > 0;
  const view = documentView(hidden ? 'Bütün haberler gizli' : 'Henüz haber yok');
  const text = hidden ? 'Bu sayıdaki bütün haberleri gizlediniz.' : 'Bu sayı hazırlandığında haber yoktu.';
  const next = hidden ? ' Yeni sürüm, varsa başka haberlerle hazırlanır.' :
    ' Haberler geldikçe yeni bir sürüm oluşturabilirsiniz.';
  view.append(!user ? emptyState('Bugünün demo haberleri henüz hazır değil. Kendi gazetenizi okumak için giriş yapın.',
    actionLink('Giriş yap', '#giris')) : current ? emptyState(text + next, newVersion(edition)) : node('p', text));
  return view;
}

// `current` is false on an older day, and on a version of today that has been replaced by a newer one.
export function newspaper(edition, category, current) {
  setChatEdition(edition);
  labelEdition(edition);
  const view = page(edition, category, current);
  // Below the heading: that one gets the focus, and a screen reader reads on from there.
  if (!current) view.querySelector('h1').after(oldNotice(edition, category));
  return view;
}

function page(edition, category, current) {
  if (category) {
    const section = tint(node('section', null, 'section'), category);
    const grid = node('div', null, 'story-grid');
    const stories = edition.stories.filter((story) => story.category === category && !story.hidden);
    section.append(node('h1', categories[category]), grid);
    if (!stories.length) {
      const hidden = edition.stories.some((story) => story.category === category);
      grid.replaceWith(emptyState(
        hidden ? 'Bu kategorideki bütün haberleri gizlediniz.' : 'Bu sayıda bu kategoriden haber yok.',
        actionLink('Ön sayfaya dön', edition.id ? '#sayi/' + edition.id : '#gazete')));
    }
    stories.forEach((story) => grid.append(article(story, edition, {badge: false, heading: 'h2'})));
    return section;
  }
  const [leadStory, ...others] = edition.stories.slice(0, frontPage).filter((story) => !story.hidden);
  if (!leadStory) return emptyEdition(edition, current);
  const layout = node('div');
  const front = node('div', null, 'front');
  const lead = node('article', null, 'lead');
  lead.append(storyMeta(leadStory, {card: lead, note: 'Manşet'}), storyTitle(leadStory, edition, 'h2'),
    node('p', leadStory.summary, 'dek'), publishers(leadStory));
  if (user && edition.id) lead.append(storyActions(leadStory, lead));
  lead.append(figure(leadStory, false) ?? '');
  const aside = node('aside', null, 'side');
  const briefs = node('section', null, 'shorts');
  briefs.append(node('h2', 'Kısa Haberler'));
  others.slice(0, 3).forEach((story) => briefs.append(article(story, edition, {className: 'short-item'})));
  if (!others.length) briefs.append(node('p', 'Bu sayıda başka haber yok.'));
  aside.append(briefs);
  front.append(lead, aside);
  // The masthead already shows the date, so only screen readers get this heading. It comes before the briefing.
  layout.append(node('h1', 'Ön Sayfa · ' + editionName(edition), 'visually-hidden'), briefingPanel(edition), front);
  // The short news are not repeated below. The order comes from the edition: the reader's interests first.
  const rest = others.slice(3);
  const sections = node('div', null, 'sections');
  new Set(rest.map((story) => story.category)).forEach((slug) => {
    const items = rest.filter((story) => story.category === slug);
    const section = tint(node('section', null, 'section'), slug);
    section.style.setProperty('--stories', items.length);
    const sectionTitle = node('h2', categories[slug]);
    const grid = node('div', null, 'story-grid');
    items.forEach((story) => grid.append(article(story, edition, {badge: false})));
    section.append(sectionTitle, grid);
    sections.append(section);
  });
  layout.append(sections);
  if (user && current) layout.append(newVersion(edition));
  return layout;
}
