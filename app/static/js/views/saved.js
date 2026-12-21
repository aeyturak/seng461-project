// Saved stories page. A story that is removed keeps its place until the page is opened again, so it can be put back.

import {actionLink, documentView, emptyState, node} from '../dom.js';
import {article} from './cards.js';

export function savedView(stories) {
  const view = documentView('Kaydedilen Haberler');
  const list = node('ul', null, 'entries saved');
  for (const story of stories) {
    const item = node('li');
    item.append(article(story, null, {heading: 'h2'}));
    list.append(item);
  }
  view.append(stories.length ? list : emptyState(
    'Henüz kaydedilmiş haber yok. Bir haberin altındaki “Haberi kaydet” düğmesi onu buraya ekler.',
    actionLink('Gazeteyi aç', '#gazete')));
  return view;
}
