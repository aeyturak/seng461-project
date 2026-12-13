// Archive page: the reader's past editions, newest first.

import {dateText, documentView, link, node} from '../dom.js';

export function archiveView(editions) {
  const view = documentView('Gazete Arşivi');
  const list = node('ul', null, 'entries');
  if (!editions.length) view.append(node('p', 'Arşivde henüz sayı yok.'));
  for (const edition of editions) {
    const item = node('li');
    item.append(node('p', dateText(edition.date) + ' · Sürüm ' + edition.version, 'meta'),
      link(edition.headline || 'Gazeteyi aç', '#sayi/' + edition.id));
    list.append(item);
  }
  view.append(list);
  return view;
}
