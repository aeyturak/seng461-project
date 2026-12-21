// Saved stories page.

import {actionLink, documentView, emptyState, node} from '../dom.js';
import {article} from './cards.js';

export function savedView(stories) {
  const view = documentView('Kaydedilen Haberler');
  const list = node('div', null, 'entries');
  stories.forEach((story) => list.append(article(story, null, {className: 'short-item'})));
  view.append(stories.length ? list : emptyState(
    'Henüz kaydedilmiş haber yok. Bir haberin altındaki “Haberi kaydet” düğmesi onu buraya ekler.',
    actionLink('Gazeteyi aç', '#gazete')));
  return view;
}
