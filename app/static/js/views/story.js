// Story page: summary, photo, publisher sources, and the save, like and hide buttons.

import {documentView, link, node, renderSource, timeNode} from '../dom.js';
import {user} from '../session.js';
import {figure, storyActions, storyMeta} from './cards.js';

export function storyView(story, editionId, fromSaved) {
  const view = documentView(story.title);
  view.prepend(storyMeta(story, {note: story.demo && 'Demo'}));
  view.append(node('p', story.summary, 'dek'), figure(story) ?? '', node('h2', 'Yayıncılar ve kaynaklar'));
  const entries = node('ul', null, 'entries');
  for (const source of story.sources) {
    const item = node('li');
    item.append(node('p', source.publisher, 'meta'), renderSource(source, source.title));
    if (source.published_at) item.append(timeNode(source.published_at));
    if (source.summary && source.summary !== story.summary) item.append(node('p', source.summary));
    entries.append(item);
  }
  view.append(entries);
  if (user) view.append(storyActions(story));
  view.append(fromSaved ? link('Kaydedilenlere dön', '#kaydedilenler')
    : link('Gazeteye dön', editionId ? '#sayi/' + editionId : '#gazete'));
  return view;
}
