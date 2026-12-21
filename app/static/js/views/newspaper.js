// Front and category pages of an edition: lead story, short news, category sections and the new version button.

import {api} from '../api.js';
import {briefingPanel, setChatEdition} from '../chat.js';
import {dateText, node, status} from '../dom.js';
import {setEditionLabels} from '../masthead.js';
import {navigate} from '../navigation.js';
import {categories, user} from '../session.js';
import {article, figure, publishers, storyActions, storyTitle} from './cards.js';

// The first stories of an edition are the reader's front page (FRONT_PAGE in app/editions.py). The stories after them
// are only for the category pages.
const frontPage = 24;

export function newspaper(edition, category) {
  setChatEdition(edition);
  setEditionLabels(dateText(edition.date), (edition.demo ? 'Demo · ' : '') + 'Sayı ' + edition.version +
    (edition.id ? ' · N° ' + edition.id : ''));
  if (category) {
    const section = node('section', null, 'section');
    const grid = node('div', null, 'story-grid');
    const stories = edition.stories.filter((story) => story.category === category && !story.hidden);
    section.append(node('h2', categories[category]), grid);
    if (!stories.length) grid.append(node('p', 'Bu kategoride haber yok.'));
    stories.forEach((story) => grid.append(article(story, edition)));
    return section;
  }
  const [leadStory, ...others] = edition.stories.slice(0, frontPage).filter((story) => !story.hidden);
  if (!leadStory) return node('p', 'Bu sayı için henüz haber yok.');
  const layout = node('div');
  const front = node('div', null, 'front');
  const lead = node('article', null, 'lead');
  lead.append(node('p', categories[leadStory.category] + ' / Manşet', 'kicker'),
    storyTitle(leadStory, edition, 'h1'), node('p', leadStory.summary, 'dek'));
  lead.append(publishers(leadStory) ?? '');
  if (user && edition.id) lead.append(storyActions(leadStory, lead));
  if (leadStory.image_url) lead.append(figure(leadStory, false));
  const aside = node('aside', null, 'side');
  const briefs = node('section', null, 'shorts');
  briefs.append(node('h2', 'Kısa Haberler'));
  others.slice(0, 3).forEach((story) => briefs.append(article(story, edition, 'short-item')));
  if (!others.length) briefs.append(node('p', 'Bu sayıda başka haber yok.'));
  aside.append(briefs);
  front.append(lead, aside);
  layout.append(briefingPanel(edition), front);
  // The short news are not repeated below. The order comes from the edition: the reader's interests first.
  const rest = others.slice(3);
  const sections = new Set(rest.map((story) => story.category));
  sections.forEach((slug) => {
    const items = rest.filter((story) => story.category === slug);
    if (!items.length) return;
    const section = node('section', null, 'section');
    const sectionTitle = node('h2', categories[slug]);
    const grid = node('div', null, 'story-grid');
    items.forEach((story) => grid.append(article(story, edition)));
    section.append(sectionTitle, grid);
    layout.append(section);
  });
  if (user && edition.id) {
    const tools = node('div', null, 'actions');
    const button = node('button', 'Bugün için yeni sürüm oluştur');
    const feedback = status('');
    button.onclick = async () => {
      button.disabled = true;
      try {
        const next = await api('/editions/today', {method: 'POST'});
        if (!next.changed) feedback.textContent = 'Son sürümden beri değişen haber yok.';
        if (button.isConnected && next.id !== edition.id) navigate('#sayi/' + next.id);
      } catch (error) {
        feedback.textContent = error.message;
      } finally {
        button.disabled = false;
      }
    };
    tools.append(button, feedback);
    layout.append(tools);
  }
  return layout;
}
