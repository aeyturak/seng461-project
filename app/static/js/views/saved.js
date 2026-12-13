// Saved stories page.

import {documentView, node} from '../dom.js';
import {article} from './cards.js';

export function savedView(stories) {
  const view = documentView('Kaydedilen Haberler');
  const list = node('div', null, 'entries');
  stories.forEach((story) => list.append(article(story, null, 'short-item')));
  view.append(stories.length ? list : node('p', 'Henüz kaydedilmiş haber yok.'));
  return view;
}
