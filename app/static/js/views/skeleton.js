// Loading skeletons: grey blocks in the layout of the page that is on its way, so little moves when it arrives.
// They are hidden from screen readers, which get "Yükleniyor…" from #page-status instead.

import {node} from '../dom.js';

function box(tag, className, ...children) {
  const element = node(tag, null, className);
  element.append(...children);
  return element;
}

const bone = (kind) => node('div', null, 'bone ' + kind);
const card = (className) => box('div', className, bone('title'), bone('line'), bone('line'), bone('short'));
const repeat = (count, make) => Array.from({length: count}, make);

function front() {
  return [
    box('div', 'brief', bone('title'), bone('line'), bone('short')),
    box('div', 'front',
      box('div', 'lead', bone('headline'), bone('line'), bone('short'), box('figure', '', bone('photo'))),
      box('div', 'side', box('div', 'shorts', ...repeat(3, () => card('short-item')))))
  ];
}

const category = () => [bone('title'), box('div', 'story-grid', ...repeat(6, () => card('')))];

const page = (...children) => [box('div', 'document', bone('headline'), ...children)];

const list = () => page(...repeat(5, () => card('short-item')));

const story = () => [box('div', 'document story', bone('headline'), bone('line'), bone('short'),
  box('figure', '', bone('photo')), box('div', 'sources', bone('title'), ...repeat(4, () => card('short-item'))))];

const kinds = {
  '': front, gazete: front, sayi: front, kategori: category, arsiv: list, kaydedilenler: list,
  haber: story, 'demo-haber': story, 'kayitli-haber': story
};

export function skeleton(route) {
  const make = Object.hasOwn(kinds, route) ? kinds[route] : () => page(bone('line'), bone('short'));
  const view = box('div', 'skeleton', ...make());
  view.setAttribute('aria-hidden', 'true');
  return view;
}
