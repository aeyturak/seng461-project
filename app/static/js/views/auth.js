// Login and registration form.

import {api} from '../api.js';
import {documentView, inputField, link, node, status} from '../dom.js';
import {navigate, returnRoute} from '../navigation.js';
import {sessionEnded, setUser} from '../session.js';

export function authView(register) {
  const view = documentView(register ? 'Kayıt Ol' : 'Giriş Yap');
  const form = node('form', null, 'stack');
  const [emailField, email] = inputField('E-posta', {type: 'email', required: true, autocomplete: 'email'});
  const [passwordField, password] = inputField('Şifre', {
    type: 'password', required: true, minLength: 8, maxLength: 128,
    autocomplete: register ? 'new-password' : 'current-password'
  });
  const button = node('button', register ? 'Kayıt ol' : 'Giriş yap');
  const feedback = status('');
  form.append(emailField, passwordField, button, feedback);
  if (sessionEnded && !register) {
    const notice = node('p', 'Oturumun sona erdi. Kaldığın sayfaya dönmek için yeniden giriş yap.', 'notice');
    notice.setAttribute('role', 'alert');
    view.append(notice);
  }
  view.append(form);
  if (!register) {
    const forgot = node('p');
    forgot.append(link('Şifremi unuttum', '#sifremi-unuttum'));
    view.append(forgot);
    view.append(node('p', 'Demo hesapları: teknoloji@example.test veya ekonomi@example.test'));
    view.append(node('p', 'Demo şifresi: DemoGazete2026!'));
  }
  form.onsubmit = async (event) => {
    event.preventDefault();
    button.disabled = true;
    feedback.textContent = 'İşleniyor…';
    try {
      setUser(await api('/auth/' + (register ? 'register' : 'login'), {
        method: 'POST', body: {email: email.value, password: password.value}
      }));
      navigate(register ? '#tercihler' : returnRoute);
    } catch (error) {
      feedback.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  };
  return view;
}
