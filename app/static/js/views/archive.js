// Archive page: one entry per day, newest first, with the last version of that day and links to the ones before it.

import {actionLink, documentView, editionName, emptyState, link, node, today} from '../dom.js';

export function archiveView(editions) {
  const view = documentView('Gazete Arşivi');
  if (!editions.length) {
    view.append(emptyState('Arşivde henüz sayı yok. Gazetenizi açtığınız her günün sayısı buraya eklenir.',
      actionLink('Bugünün gazetesini aç', '#gazete')));
    return view;
  }
  const list = node('ul', null, 'entries');
  for (const [latest, ...older] of Object.values(Object.groupBy(editions, (edition) => edition.date))) {
    const item = node('li');
    const name = (latest.date === today() ? 'Bugün · ' : '') + editionName(latest) + (older.length ? ' (son)' : '');
    item.append(node('p', name, 'meta'), link(latest.headline || 'Gazeteyi aç', '#sayi/' + latest.id));
    if (older.length) {
      const versions = node('p', 'Önceki sürümler:', 'versions');
      older.forEach(({id, version}) => versions.append(' ', link(version + '. sürüm', '#sayi/' + id)));
      item.append(versions);
    }
    list.append(item);
  }
  view.append(list);
  return view;
}
