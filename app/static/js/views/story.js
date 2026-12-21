// Story page: summary, photo, publisher sources, and the save, like, hide and share buttons.

import {documentView, node, renderSource, timeNode} from '../dom.js';
import {backLink} from '../navigation.js';
import {figure, storyActions, storyMeta} from './cards.js';

// `fallback` is where the link back leads when the page before is unknown.
export function storyView(story, fallback) {
  const view = documentView(story.title);
  const meta = storyMeta(story, {note: story.demo && 'Demo'});
  meta.id = 'story-meta';
  // The heading gets the focus, so a screen reader would skip the line above it.
  view.querySelector('h1').setAttribute('aria-describedby', meta.id);
  view.prepend(meta);
  view.append(node('p', story.summary, 'dek'), figure(story) ?? '', node('h2', 'Yayıncılar ve kaynaklar'));
  const entries = node('ul', null, 'entries');
  for (const source of story.sources) {
    const item = node('li');
    item.append(node('p', source.publisher, 'meta'), renderSource(source, source.title));
    if (source.published_at) item.append(timeNode(source.published_at));
    if (source.summary && source.summary !== story.summary) item.append(node('p', source.summary));
    entries.append(item);
  }
  view.append(entries, storyActions(story), backLink(fallback));
  return view;
}
