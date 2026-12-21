// Password reset: ask for a link by e-mail, then choose a new password with the token from that link.

import {api} from '../api.js';
import {documentView, link, status} from '../dom.js';
import {emailField, fieldForm, passwordField} from '../fields.js';
import {setUser} from '../session.js';

// `send` returns the message that takes the place of the form.
function resetForm(title, field, label, busyLabel, send) {
  const view = documentView(title);
  const form = fieldForm([field], label, busyLabel, async () => {
    const done = status(await send(field.input.value));
    done.tabIndex = -1;
    form.replaceChildren(done);
    done.focus();
  });
  view.append(form, link('Giriş sayfasına dön', '#giris'));
  return view;
}

export function resetRequestView() {
  return resetForm('Şifremi Unuttum', emailField(), 'Sıfırlama bağlantısı gönder', 'Gönderiliyor…', async (email) =>
    (await api('/auth/password-reset', {method: 'POST', body: {email}})).detail);
}

export function resetConfirmView(token = '') {
  const field = passwordField('Yeni şifre', true);
  return resetForm('Yeni Şifre', field, 'Şifreyi değiştir', 'Şifre değiştiriliyor…', async (password) => {
    try {
      await api('/auth/password-reset/confirm', {method: 'POST', body: {token, password}});
    } catch (error) {
      // A cut-off link gives a 422 about the token, which means nothing to the reader.
      if (error.status === 400 || error.fields?.token) {
        error.message = 'Bağlantı geçersiz veya süresi dolmuş.';
        error.fields = {};
        error.help = link('Yeni bir bağlantı isteyin', '#sifremi-unuttum');
      }
      throw error;
    }
    setUser(null);  // The server closed every session of this account.
    return 'Şifreniz değişti. Yeni şifrenizle giriş yapabilirsiniz.';
  });
}
