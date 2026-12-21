// Story page: summary, photo, publisher sources, and the save, like, hide and share buttons.

import {documentView, node, renderSource, timeNode} from '../dom.js';
import {backLink} from '../navigation.js';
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
  // The saved address is also the one that is shared, so it may be open without the story being on the saved list.
  const fallback = editionId ? '#sayi/' + editionId : fromSaved && story.saved ? '#kaydedilenler' : '#gazete';
  view.append(entries, storyActions(story), backLink(fallback));
  return view;
}
