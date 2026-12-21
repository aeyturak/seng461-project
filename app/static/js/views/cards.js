// Story building blocks shared by the front page, story page and saved list: photo, headline, card and actions.

import {api} from '../api.js';
import {link, node, setStatus, status, timeNode, whileBusy} from '../dom.js';
import {markStory} from '../editions.js';
import {isRead} from '../read.js';
import {categories, user} from '../session.js';
import {share} from '../share.js';
import {toast} from '../toast.js';

// The photo of the demo stories, the only one whose content and licence are known here. It is served from a copy, so
// the demo needs no other site.
const demoPhoto = 'Turkey_Bosporus.jpg';
const demoPhotoCopy = '/static/img/istanbul-bosporus.jpg';
const demoPhotoPage = 'https://commons.wikimedia.org/wiki/File:Istanbul,_Turkey_Bosporus.jpg';

// The photo with its credit, or null if there is none or its address cannot be used. `lazy` for every photo but the
// lead one: the browser then loads it only when it is about to be seen.
export function figure(story, lazy = true) {
  if (!story.image_url || !URL.canParse(story.image_url, location.origin)) return null;
  const src = new URL(story.image_url, location.origin);
  if (src.origin !== location.origin && src.protocol !== 'https:') return null;
  const known = src.href.endsWith(demoPhoto);
  const frame = node('figure');
  const image = node('img');
  image.alt = known ? 'İstanbul Boğazı’nda asma köprü, kıyıda cami ve evler, önde bir yolcu teknesi' : '';  // The headline says the rest.
  image.referrerPolicy = 'no-referrer';
  // The 9:4 crop of paper.css, so the browser reserves the space before the photo arrives.
  image.width = 900;
  image.height = 400;
  if (lazy) image.loading = 'lazy';
  image.src = known ? demoPhotoCopy : src.href;
  // A deleted photo, or one that its publisher does not allow on other sites: show the story as one without a photo.
  image.addEventListener('error', () => frame.remove());
  frame.append(image);
  if (!story.image_credit) return frame;
  const caption = node('figcaption', known ? null : story.image_credit);
  if (known) caption.append(link(story.image_credit, demoPhotoPage, true), ' · ',
    link('Lisans', 'https://creativecommons.org/licenses/by/2.0/', true));
  frame.append(caption);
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
  return node('p', names.length + ' kaynak: ' + names.join(', '), 'publishers');
}

// Gives an element the colour of a category, as --category (paper.css).
export function tint(element, slug) {
  element.style.setProperty('--category', 'var(--color-' + slug + ')');
  return element;
}

// The line above a headline: category badge, a note, and the time of the newest source. A `card` that the reader has
// opened before is marked as read. No badge where the heading of the section already names the category.
export function storyMeta(story, {card, note, badge = true} = {}) {
  const line = node('p', null, 'story-meta');
  if (badge) line.append(tint(node('span', categories[story.category], 'badge'), story.category));
  if (note) line.append(node('span', note));
  const times = story.sources.map((source) => Date.parse(source.published_at)).filter(Number.isFinite);
  if (times.length) line.append(timeNode(Math.max(...times), true));
  if (card && isRead(story)) {
    card.classList.add('read');
    line.append(node('span', 'Okundu'));
  }
  return line;
}

function toggle(labels, pressed, send, done = () => {}) {
  const button = node('button', null, 'story-action');
  button.type = 'button';
  const show = () => {
    button.textContent = labels[pressed ? 1 : 0];
    button.setAttribute('aria-pressed', String(pressed));
  };
  show();
  button.onclick = () => whileBusy(button, async () => {
    if (!await send(!pressed)) return;
    pressed = !pressed;
    show();
    done(pressed);
  });
  return button;
}

// #haber/… opens only for the owner of the edition, so the shared address is one that opens for others too: a demo
// story for everyone, any other story for every signed-in reader.
function shareButton(story) {
  const button = node('button', 'Paylaş', 'story-action');
  button.type = 'button';
  button.onclick = () => whileBusy(button, () => share(story.title, storyPath(story, story.demo ? {} : null)));
  return button;
}

// Save, like, hide and share; without an account only share. `card` is replaced by an undo line when the story is
// hidden.
export function storyActions(story, card) {
  const actions = node('div', null, 'story-actions');
  if (!user) {
    actions.append(shareButton(story));
    return actions;
  }
  const feedback = status('');
  const path = '/articles/' + story.article_id + '/interactions';
  const run = async (path, options) => {
    setStatus(feedback, '');
    try {
      await api(path, options);
      return true;
    } catch (error) {
      setStatus(feedback, error.message, true);
      return false;
    }
  };
  const set = (action, undoPath, field) => async (on) => {
    const done = await (on ? run(path, {method: 'POST', body: {action}}) : run(undoPath, {method: 'DELETE'}));
    if (done) {
      story[field] = on;
      markStory(story, field, on);
    }
    return done;
  };
  const hide = set('hide', path + '/hide', 'hidden');
  const save = toggle(['Haberi kaydet', 'Kaydedildi ✓'], story.saved, set('save', '/saved/' + story.article_id, 'saved'),
    (saved) => saved ? toast('Haber kaydedildi.') :
      toast('Haber kaydedilenlerden kaldırıldı.', {action: {label: 'Geri al', run: () => save.click()}}));
  actions.append(save,
    toggle(['Beğen', 'Beğenildi ♥'], story.liked, set('like', path + '/like', 'liked')));
  if (card) {
    const button = node('button', 'Gizle', 'story-action');
    button.type = 'button';
    button.onclick = async () => {
      if (await whileBusy(button, () => hide(true))) {
        const notice = node('div', null, card.className + ' hidden-story');
        const undo = node('button', 'Geri al', 'story-action');
        undo.type = 'button';
        undo.onclick = async () => {
          if (await whileBusy(undo, () => hide(false))) {
            notice.replaceWith(card);
            button.focus();
          } else {
            notice.append(feedback);
          }
        };
        notice.append(node('p', '“' + story.title + '” gizlendi. Yeni sayılarda da gösterilmeyecek.'), undo);
        card.replaceWith(notice);
        undo.focus();
      }
    };
    actions.append(button);
  } else {
    actions.append(toggle(['Gizle', 'Gizlendi · geri al'], story.hidden, hide));
  }
  actions.append(shareButton(story), feedback);
  return actions;
}

// `edition` is null on the saved list. A story that is hidden there stays on it.
export function article(story, edition, {className, badge, heading = 'h3'} = {}) {
  const item = node('article', null, className);
  item.append(storyMeta(story, {card: item, badge}), storyTitle(story, edition, heading),
    node('p', story.summary), publishers(story));
  if (user) item.append(storyActions(story, edition && item));
  return item;
}
