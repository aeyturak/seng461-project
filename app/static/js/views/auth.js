// Login and registration form.

import {api} from '../api.js';
import {documentView, link, node} from '../dom.js';
import {emailField, fieldForm, passwordField} from '../fields.js';
import {navigate, returnRoute} from '../navigation.js';
import {sessionEnded, setUser} from '../session.js';

// The accounts of app/seed.py; README.md lists them too.
const demoAccounts = {Teknoloji: 'teknoloji@example.test', Ekonomi: 'ekonomi@example.test'};
const demoPassword = 'DemoGazete2026!';

function demoFill(form, email, password) {
  const box = node('div', 'Demo hesabıyla doldur:', 'actions hint');
  for (const [label, address] of Object.entries(demoAccounts)) {
    const button = node('button', label, 'link-button');
    button.type = 'button';
    button.onclick = () => {
      email.input.value = address;
      password.input.value = demoPassword;
      for (const {input} of [email, password]) input.dispatchEvent(new Event('input', {bubbles: true}));
      form.querySelector('button:not([type])').focus();
    };
    box.append(button);
  }
  return box;
}

// `reason` says why a page that needs an account shows the login form instead.
export function authView(register, reason) {
  const view = documentView(register ? 'Kayıt Ol' : 'Giriş Yap');
  const email = emailField();
  const password = passwordField('Şifre', register);
  const form = fieldForm([email, password], register ? 'Kayıt ol' : 'Giriş yap',
    register ? 'Kayıt olunuyor…' : 'Giriş yapılıyor…', async () => {
      try {
        setUser(await api('/auth/' + (register ? 'register' : 'login'), {
          method: 'POST', body: {email: email.input.value, password: password.input.value}
        }));
      } catch (error) {
        if (error.status === 409) {
          Object.assign(error, {fields: {email: error.message}, help: link('Giriş yapın', '#giris')});
        }
        throw error;
      }
      navigate(register ? '#tercihler' : returnRoute);
    });
  if (!register && sessionEnded) reason = 'Oturumunuz sona erdi. Kaldığınız sayfaya dönmek için yeniden giriş yapın.';
  if (reason) {
    const notice = node('p', reason, 'notice');
    notice.setAttribute('role', 'alert');
    view.append(notice);
  }
  const links = node('div', null, 'actions');
  if (register) links.append(link('Zaten hesabınız var mı? Giriş yapın', '#giris'));
  else links.append(link('Hesabınız yok mu? Kayıt olun', '#kayit'), link('Şifremi unuttum', '#sifremi-unuttum'));
  view.append(form, links);
  if (!register) view.append(demoFill(form, email, password));
  return view;
}
