// Password reset: ask for a link by e-mail, then choose a new password with the token from that link.

import {api} from '../api.js';
import {documentView, inputField, link, node, status} from '../dom.js';
import {setUser} from '../session.js';

function resetForm(title, field, label, send) {
  const view = documentView(title);
  const form = node('form', null, 'stack');
  const button = node('button', label);
  const feedback = status('');
  form.append(field, button, feedback);
  view.append(form, link('Giriş sayfasına dön', '#giris'));
  form.onsubmit = async (event) => {
    event.preventDefault();
    button.disabled = true;
    feedback.textContent = 'İşleniyor…';
    try {
      form.replaceChildren(status(await send()));
    } catch (error) {
      feedback.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  };
  return view;
}

export function resetRequestView() {
  const [field, email] = inputField('E-posta', {type: 'email', required: true, autocomplete: 'email'});
  return resetForm('Şifremi Unuttum', field, 'Sıfırlama bağlantısı gönder', async () =>
    (await api('/auth/password-reset', {method: 'POST', body: {email: email.value}})).detail);
}

export function resetConfirmView(token = '') {
  const [field, password] = inputField('Yeni şifre (en az 8 karakter)', {
    type: 'password', required: true, minLength: 8, maxLength: 128, autocomplete: 'new-password'
  });
  return resetForm('Yeni Şifre', field, 'Şifreyi değiştir', async () => {
    await api('/auth/password-reset/confirm', {method: 'POST', body: {token, password: password.value}});
    setUser(null);  // The server closed every session of this account.
    return 'Şifreniz değişti. Yeni şifrenizle giriş yapabilirsiniz.';
  });
}
