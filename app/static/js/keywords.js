// Keyword field: a list of tags and an input that adds to it. Enter, a comma and a pasted list add; the × button, and
// Backspace in the empty input, remove. The limits are those of Preferences in app/schemas.py.

import {node} from './dom.js';
import {field, size} from './fields.js';

const LIMIT = 20;
const LENGTH = 60;
const lower = (word) => word.toLocaleLowerCase('tr');

// The server also counts the order as a change, so the words stay in the order in which they were added.
export function keywordField(saved) {
  const words = [...saved];
  const keywords = field('keywords', 'Anahtar kelimeler',
    `Enter veya virgülle ekleyin. En fazla ${LIMIT} kelime, her biri en fazla ${LENGTH} karakter.`, commit,
    {type: 'text', required: false, autocomplete: 'off', enterKeyHint: 'enter', placeholder: 'Örn. Galatasaray, yapay zekâ'});
  const {input} = keywords;
  const tags = node('ul', null, 'tags');
  const count = node('p', null, 'hint');
  tags.setAttribute('aria-label', 'Eklenen anahtar kelimeler');
  count.setAttribute('role', 'status');
  input.before(tags);
  input.after(count);

  function report(message) {
    count.textContent = `${words.length}/${LIMIT}` + (message ? ' · ' + message : '');
  }

  function addTag(word) {
    const tag = node('li', word);
    const button = node('button', '×', 'link-button');
    button.type = 'button';
    button.setAttribute('aria-label', `“${word}” kelimesini sil`);
    button.onclick = () => {
      const next = tag.nextElementSibling ?? tag.previousElementSibling;
      (next?.querySelector('button') ?? input).focus();
      remove(tag, word);
    };
    tag.append(button);
    tags.append(tag);
  }

  function remove(tag, word) {
    tag.remove();
    words.splice(words.indexOf(word), 1);
    report(`“${word}” silindi.`);
    keywords.fail('');
    tags.dispatchEvent(new Event('input', {bubbles: true}));  // The form clears its own error too.
  }

  // Moves the words of the input to the list. Words that do not fit stay, and the reason is returned.
  function commit() {
    const typed = input.value.split(',').map((word) => word.trim()).filter(Boolean);
    const rest = [];
    let problem = '';
    for (const word of typed) {
      if (words.some((other) => lower(other) === lower(word))) {
        report(`“${word}” zaten ekli.`);
      } else if (size(word) > LENGTH || words.length === LIMIT) {
        problem ||= size(word) > LENGTH ? `Bir anahtar kelime en fazla ${LENGTH} karakter olabilir.` :
          `En fazla ${LIMIT} anahtar kelime ekleyebilirsiniz.`;
        rest.push(word);
      } else {
        words.push(word);
        addTag(word);
        report(`“${word}” eklendi.`);
      }
    }
    // Writing the same words back would only move the caret of a reader who is correcting them.
    if (!typed.length || rest.length < typed.length) input.value = rest.join(', ');
    return problem;
  }

  input.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      keywords.fail(commit());
    } else if (event.key === 'Backspace' && !event.repeat && !input.value && words.length) {
      remove(tags.lastElementChild, words.at(-1));
    }
  });
  // Not on keydown: phone keyboards do not report the comma there, and a pasted list has no key at all.
  input.addEventListener('input', () => {
    if (input.value.includes(',')) keywords.fail(commit());
  });
  words.forEach(addTag);
  report();
  return Object.assign(keywords, {words});
}
