// Shares an address of the paper: with the share sheet of the system, or by copying it where there is none.

import {toast} from './toast.js';

export async function share(title, hash) {
  const url = location.origin + '/' + hash;
  if (navigator.share) {
    try {
      await navigator.share({title, url});
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;  // The reader closed the sheet.
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast('Bağlantı kopyalandı.');
  } catch {
    // No permission, or a page without https. An error stays open, so the address can be selected by hand.
    toast('Bağlantı kopyalanamadı. Adres: ' + url, {error: true});
  }
}
