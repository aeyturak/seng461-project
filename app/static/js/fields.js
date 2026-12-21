// Form fields with their own hint and error line, and the form that checks and sends them. The rules repeat those of
// the server (app/schemas.py), so a mistake is explained in Turkish before anything is sent.

import {node, setStatus, status, whileBusy} from './dom.js';

// The server counts characters. `length` and maxLength count an emoji twice, so neither of them is used.
export const size = (text) => [...text].length;

function checkEmail(value) {
  if (!value) return 'E-posta adresinizi yazın.';
  if (size(value) > 254) return 'E-posta en fazla 254 karakter olabilir.';
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value) ? '' : 'Geçerli bir e-posta girin, örneğin ad@ornek.com.';
}

function checkPassword(value) {
  if (!value) return 'Şifrenizi yazın.';
  if (size(value) < 8) return 'Şifre en az 8 karakter olmalı.';
  return size(value) > 128 ? 'Şifre en fazla 128 karakter olabilir.' : '';
}

// The label, hint and error are siblings of the input, so its name stays short; the hint and error describe it.
export function field(name, label, hint, check, options) {
  const box = node('div', null, 'field');
  const caption = node('label', label);
  const input = node('input');
  const note = node('p', hint, 'hint');
  const error = node('p', null, 'status');
  Object.assign(input, {id: 'field-' + name, name, required: true}, options);
  caption.htmlFor = input.id;
  note.id = input.id + '-hint';
  error.id = input.id + '-error';
  input.setAttribute('aria-describedby', note.id + ' ' + error.id);
  const fail = (message) => {
    setStatus(error, message, Boolean(message));
    input.setAttribute('aria-invalid', String(Boolean(message)));
  };
  fail('');
  input.addEventListener('input', () => fail(''));
  box.append(caption, note, input, error);
  return {name, box, input, error, fail, check: () => check(input.value)};
}

export function emailField() {
  return field('email', 'E-posta', '', checkEmail, {type: 'email', autocomplete: 'email'});
}

export function passwordField(label, isNew) {
  const password = field('password', label, isNew ? 'En az 8, en fazla 128 karakter.' : '', checkPassword, {
    type: 'password', autocomplete: isNew ? 'new-password' : 'current-password', autocapitalize: 'none', spellcheck: false
  });
  const {input} = password;
  const toggle = node('button', null, 'link-button');
  toggle.type = 'button';
  password.show = (visible) => {
    input.type = visible ? 'text' : 'password';
    toggle.textContent = visible ? 'Gizle' : 'Göster';
    toggle.setAttribute('aria-label', visible ? 'Şifreyi gizle' : 'Şifreyi göster');
  };
  password.show(false);
  toggle.onclick = () => password.show(input.type === 'password');
  const line = node('div', null, 'password');
  input.replaceWith(line);
  line.append(input, toggle);

  // Only key events know about Caps Lock, and autofill may send one without getModifierState.
  const capsLock = status('');
  const warn = (event) => setStatus(capsLock, event.getModifierState?.('CapsLock') ? 'Caps Lock açık.' : '');
  input.addEventListener('keydown', warn);
  input.addEventListener('keyup', warn);
  input.addEventListener('blur', () => setStatus(capsLock, ''));
  line.after(capsLock);
  return password;
}

// A form that sends itself with `send` once every field passes its check. An error from the server goes under the
// field it names, or else under the button; `error.help` may add a link that solves it.
export function fieldForm(fields, label, busyLabel, send) {
  const form = node('form', null, 'stack');
  const button = node('button', label);
  const feedback = status('');
  form.noValidate = true;  // The browser's own messages are in its language, and its e-mail rule is another one.
  form.append(...fields.map((item) => item.box), button, feedback);
  form.addEventListener('input', () => setStatus(feedback, ''));
  const refuse = (messages) => {
    const wrong = fields.filter((item) => messages[item.name]);
    wrong.forEach((item) => item.fail(messages[item.name]));
    wrong[0]?.input.focus();
    return wrong[0];
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    setStatus(feedback, '');
    if (refuse(Object.fromEntries(fields.map((item) => [item.name, item.check()])))) return;
    whileBusy(button, async () => {
      fields.forEach((item) => item.show?.(false));  // The browser may store the text of a visible field.
      button.textContent = busyLabel;
      try {
        await send();
      } catch (error) {
        const wrong = refuse(error.fields ?? {});
        if (!wrong) setStatus(feedback, error.message, true);
        if (error.help) (wrong?.error ?? feedback).append(' ', error.help);
      } finally {
        button.textContent = label;
      }
    });
  };
  return form;
}
