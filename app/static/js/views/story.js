// Story page: summary, photo, publisher sources, and the save or unsave button.

import {api} from '../api.js';
import {documentView, link, node, renderSource, status, timestampFormat} from '../dom.js';
import {navigate} from '../navigation.js';
import {categories, user} from '../session.js';
import {figure} from './cards.js';

export function storyView(story, editionId, saveId) {
  const view = documentView(story.title);
  view.prepend(node('p', (story.demo ? 'Demo · ' : '') + categories[story.category], 'kicker'));
  view.append(node('p', story.summary, 'dek'));
  if (story.image_url) view.append(figure(story));
  view.append(node('h2', 'Yayıncılar ve kaynaklar'));
  const entries = node('ul', null, 'entries');
  for (const source of story.sources) {
    const item = node('li');
    item.append(node('p', source.publisher, 'meta'), renderSource(source, source.title));
    if (source.published_at) item.append(node('time', timestampFormat.format(new Date(source.published_at))));
    if (source.summary && source.summary !== story.summary) item.append(node('p', source.summary));
    entries.append(item);
  }
  view.append(entries);
  if (user) {
    const actions = node('div', null, 'actions');
    const feedback = status('');
    const button = node('button', saveId ? 'Kaydı kaldır' : 'Haberi kaydet');
    button.onclick = async () => {
      button.disabled = true;
      try {
        if (saveId) {
          await api('/saved/' + saveId, {method: 'DELETE'});
          navigate('#kaydedilenler');
        } else {
          await api('/articles/' + story.article_id + '/interactions', {method: 'POST', body: {action: 'save'}});
          feedback.textContent = 'Haber kaydedildi.';
        }
      } catch (error) {
        feedback.textContent = error.message;
      } finally {
        button.disabled = false;
      }
    };
    actions.append(button, feedback);
    view.append(actions);
  }
  view.append(link('Gazeteye dön', editionId ? '#sayi/' + editionId : '#gazete'));
  return view;
}
