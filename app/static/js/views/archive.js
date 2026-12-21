// Archive page: the reader's past editions, newest first.

import {actionLink, dateText, documentView, emptyState, link, node} from '../dom.js';

export function archiveView(editions) {
  const view = documentView('Gazete Arşivi');
  if (!editions.length) {
    view.append(emptyState('Arşivde henüz sayı yok. Gazetenizi açtığınız her günün sayısı buraya eklenir.',
      actionLink('Bugünün gazetesini aç', '#gazete')));
    return view;
  }
  const list = node('ul', null, 'entries');
  for (const edition of editions) {
    const item = node('li');
    item.append(node('p', dateText(edition.date) + ' · Sürüm ' + edition.version, 'meta'),
      link(edition.headline || 'Gazeteyi aç', '#sayi/' + edition.id));
    list.append(item);
  }
  view.append(list);
  return view;
}
