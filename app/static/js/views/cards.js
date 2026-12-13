// Story building blocks shared by the front page, story page and saved list: photo, headline link and card.

import {link, node} from '../dom.js';
import {categories} from '../session.js';

const photoPage = 'https://commons.wikimedia.org/wiki/File:Istanbul,_Turkey_Bosporus.jpg';

export function figure(story) {
  const frame = node('figure');
  const src = new URL(story.image_url, location.origin);
  if (src.origin !== location.origin && src.protocol !== 'https:') return frame;
  const image = node('img');
  image.alt = story.demo ? 'İstanbul Boğazı’nda kıyıya uzanan şehir manzarası' : story.title;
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

export function article(story, edition, className) {
  const item = node('article', null, className);
  item.append(node('p', categories[story.category], 'kicker'), storyTitle(story, edition, 'h3'),
    node('p', story.summary));
  return item;
}
