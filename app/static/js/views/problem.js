// Pages shown instead of a view: the address does not exist, or its request failed.

import {ApiError} from '../api.js';
import {actionLink, documentView, link, node} from '../dom.js';

export function notFoundView(message = 'Bu adreste bir sayfa yok. Bağlantı eski ya da eksik olabilir.') {
  const view = documentView('Bulunamadı');
  view.append(node('p', message), actionLink('Gazeteye dön', '#gazete'));
  return view;
}

export function errorView(error, retry) {
  const view = documentView('Sayfa yüklenemedi');
  const message = node('p', error instanceof ApiError ? error.message : 'Sayfa hazırlanırken bir sorun oluştu.');
  message.setAttribute('role', 'alert');
  const actions = node('div', null, 'actions');
  const again = node('button', 'Tekrar dene');
  again.type = 'button';
  again.onclick = () => retry();
  actions.append(again);
  if (!['', '#gazete'].includes(location.hash)) actions.append(link('Gazeteye dön', '#gazete'));
  view.append(message, actions);
  return view;
}
