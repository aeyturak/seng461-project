// Story building blocks shared by the front page, story page and saved list: photo, headline link, card and actions.

import {api} from '../api.js';
import {link, node, status} from '../dom.js';
import {categories, user} from '../session.js';

const photoPage = 'https://commons.wikimedia.org/wiki/File:Istanbul,_Turkey_Bosporus.jpg';

// `lazy` for every photo but the lead one: the browser then loads it only when it is about to be seen.
export function figure(story, lazy = true) {
  const frame = node('figure');
  const src = new URL(story.image_url, location.origin);
  if (src.origin !== location.origin && src.protocol !== 'https:') return frame;
  const image = node('img');
  image.alt = story.demo ? 'İstanbul Boğazı’nda kıyıya uzanan şehir manzarası' : story.title;
  image.referrerPolicy = 'no-referrer';
  // The 9:4 crop of paper.css, so the browser reserves the space before the photo arrives.
  image.width = 900;
  image.height = 400;
  if (lazy) image.loading = 'lazy';
  image.src = src.href;
  image.addEventListener('error', () => {
    image.remove();
    frame.prepend(node('p', 'Fotoğraf yüklenemedi.', 'status'));
  });
  const caption = node('figcaption');
  if (story.demo) {
    caption.append(link(story.image_credit, photoPage, true), ' · ',
      link('Lisans', 'https://creativecommons.org/licenses/by/2.0/', true));
  } else {
    caption.textContent = story.image_credit;
  }
  frame.append(image, caption);
  return frame;
}

function storyPath(story, edition) {
  if (edition?.id) return '#haber/' + edition.id + '/' + story.id;
  if (edition) return '#demo-haber/' + story.id;
  return '#kayitli-haber/' + story.id + '/' + story.article_id;
}

export function storyTitle(story, edition, tag) {
  const title = node(tag);
  const anchor = link(story.title, storyPath(story, edition));
  anchor.className = 'headline-link';
  title.append(anchor);
  return title;
}

export function publishers(story) {
  const names = [...new Set(story.sources.map((source) => source.publisher))];
  return names.length > 1 ? node('p', names.length + ' kaynak: ' + names.join(', '), 'publishers') : null;
}

function toggle(labels, pressed, send) {
  const button = node('button', null, 'story-action');
  button.type = 'button';
  const show = () => {
    button.textContent = labels[pressed ? 1 : 0];
    button.setAttribute('aria-pressed', String(pressed));
  };
  show();
  button.onclick = async () => {
    button.disabled = true;
    if (await send(!pressed)) pressed = !pressed;
    show();
    button.disabled = false;
  };
  return button;
}

// Save, like and hide. `card` is replaced by an undo line when the story is hidden.
export function storyActions(story, card) {
  const actions = node('div', null, 'story-actions');
  const feedback = status('');
  const path = '/articles/' + story.article_id + '/interactions';
  const run = async (path, options) => {
    feedback.textContent = '';
    try {
      await api(path, options);
      return true;
    } catch (error) {
      feedback.textContent = error.message;
      return false;
    }
  };
  const set = (action, undoPath, field) => async (on) => {
    const done = await (on ? run(path, {method: 'POST', body: {action}}) : run(undoPath, {method: 'DELETE'}));
    if (done) story[field] = on;
    return done;
  };
  const hide = set('hide', path + '/hide', 'hidden');
  actions.append(
    toggle(['Haberi kaydet', 'Kaydedildi ✓'], story.saved, set('save', '/saved/' + story.article_id, 'saved')),
    toggle(['Beğen', 'Beğenildi ♥'], story.liked, set('like', path + '/like', 'liked')));
  if (card) {
    const button = node('button', 'Gizle', 'story-action');
    button.type = 'button';
    button.onclick = async () => {
      button.disabled = true;
      if (await hide(true)) {
        const notice = node('div', null, card.className + ' hidden-story');
        const undo = node('button', 'Geri al', 'story-action');
        undo.type = 'button';
        undo.onclick = async () => {
          undo.disabled = true;
          if (await hide(false)) {
            notice.replaceWith(card);
            button.focus();
          } else {
            notice.append(feedback);
          }
          undo.disabled = false;
        };
        notice.append(node('p', '“' + story.title + '” gizlendi. Yeni sayılarda da gösterilmeyecek.'), undo);
        card.replaceWith(notice);
        undo.focus();
      }
      button.disabled = false;
    };
    actions.append(button);
  } else {
    actions.append(toggle(['Gizle', 'Gizlendi · geri al'], story.hidden, hide));
  }
  actions.append(feedback);
  return actions;
}

export function article(story, edition, className) {
  const item = node('article', null, className);
  item.append(node('p', categories[story.category], 'kicker'), storyTitle(story, edition, 'h3'),
    node('p', story.summary), publishers(story) ?? '');
  if (user && edition?.id) item.append(storyActions(story, item));
  return item;
}
