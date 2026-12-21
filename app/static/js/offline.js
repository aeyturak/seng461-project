// Offline strip at the top of the page. The browser only knows whether the device has a network at all; a server that
// does not answer is reported by the page or button that asked it.

import {toast} from './toast.js';

const strip = document.querySelector('#offline');

function update() {
  strip.textContent = navigator.onLine ? '' :
    'Çevrimdışısınız. Açık sayfayı okuyabilirsiniz; yeni sayfalar bağlantı gelince açılır.';
}

export function initOffline() {
  update();
  window.addEventListener('offline', update);
  window.addEventListener('online', () => {
    update();
    toast('Yeniden çevrimiçisiniz.');
  });
}
