// Story page: summary, photo, publisher sources, and the save, like and hide buttons.

import {documentView, link, node, renderSource, timestampFormat} from '../dom.js';
import {categories, user} from '../session.js';
import {figure, storyActions} from './cards.js';

export function storyView(story, editionId, fromSaved) {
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
  if (user) view.append(storyActions(story));
  view.append(fromSaved ? link('Kaydedilenlere dön', '#kaydedilenler')
    : link('Gazeteye dön', editionId ? '#sayi/' + editionId : '#gazete'));
  return view;
}
