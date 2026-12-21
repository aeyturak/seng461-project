// Interests form: followed categories and keywords.

import {api} from '../api.js';
import {documentView, node} from '../dom.js';
import {fieldForm} from '../fields.js';
import {keywordField} from '../keywords.js';
import {navigate, setUnsaved} from '../navigation.js';
import {categories, setUser, user} from '../session.js';
import {toast} from '../toast.js';

// The server accepts at most 8 interests. There are 8 categories, so the reader cannot go over it.
const LIMIT = 8;

function categoryChips(interests) {
  const box = node('fieldset');
  const count = node('p', null, 'hint');
  const chips = node('div', null, 'chips');
  count.setAttribute('role', 'status');
  for (const [slug, label] of Object.entries(categories)) {
    const chip = node('label');
    const input = node('input');
    Object.assign(input, {type: 'checkbox', value: slug, checked: interests.includes(slug)});
    chip.append(input, label);
    chips.append(chip);
  }
  const selected = () => Array.from(chips.querySelectorAll(':checked'), (input) => input.value);
  const report = () => { count.textContent = `${selected().length}/${LIMIT} seçili`; };
  chips.addEventListener('change', report);
  report();
  box.append(node('legend', 'Takip ettiğiniz kategoriler'), count, chips);
  return {box, selected, check: () => ''};
}

export function preferencesView(profile) {
  const view = documentView('İlgi Alanlarım');
  const interests = categoryChips(profile.interests);
  const keywords = keywordField(profile.keywords);
  const state = () => JSON.stringify([interests.selected(), keywords.words, keywords.input.value.trim()]);
  const saved = state();
  const form = fieldForm([interests, keywords], 'Kaydet ve gazeteyi aç', 'Kaydediliyor…', async () => {
    setUser(await api('/preferences', {
      method: 'PUT', body: {interests: interests.selected(), keywords: keywords.words}
    }));
    setUnsaved(null);
    navigate('#gazete');
    toast('İlgi alanlarınız kaydedildi.');
  });
  // After the session has ended nothing can be saved, so there is nothing to ask.
  setUnsaved(() => user && state() !== saved);
  view.append(node('p', 'Seçtiğiniz kategoriler ve anahtar kelimelerle ilgili haberler gazetenizde öne çıkar. ' +
    'Seçim yapmazsanız haberler önem sırasına göre dizilir.'), form);
  return view;
}
