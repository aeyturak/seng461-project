// Interests form: followed categories and keywords.

import {api} from '../api.js';
import {documentView, inputField, node, onSubmit, setStatus, status} from '../dom.js';
import {navigate} from '../navigation.js';
import {categories, setUser} from '../session.js';
import {toast} from '../toast.js';

export function preferencesView(profile) {
  const view = documentView('İlgi Alanlarım');
  const form = node('form', null, 'stack');
  const fieldset = node('fieldset');
  fieldset.append(node('legend', 'Takip ettiğiniz kategoriler'));
  const choices = node('div', null, 'checks');
  Object.entries(categories).forEach(([slug, label]) => {
    const option = node('label');
    const check = node('input');
    Object.assign(check, {type: 'checkbox', value: slug, checked: profile.interests.includes(slug)});
    option.append(check, ' ' + label);
    choices.append(option);
  });
  fieldset.append(choices);
  const [field, words] = inputField('Anahtar kelimeler (virgülle ayırın)', {
    type: 'text', value: profile.keywords.join(', '), placeholder: 'Örn. Galatasaray, yapay zekâ'
  });
  const button = node('button', 'Kaydet ve gazeteyi aç');
  const feedback = status('');
  form.append(fieldset, field, button, feedback);
  view.append(form);
  onSubmit(form, button, async () => {
    setStatus(feedback, '');
    try {
      setUser(await api('/preferences', {method: 'PUT', body: {
        interests: Array.from(choices.querySelectorAll(':checked'), (option) => option.value),
        keywords: words.value.split(',').map((word) => word.trim()).filter(Boolean)
      }}));
      navigate('#gazete');
      toast('İlgi alanlarınız kaydedildi.');
    } catch (error) {
      setStatus(feedback, error.message, true);
    }
  });
  return view;
}
