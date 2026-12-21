// Story page: summary, photo, the publishers to read it from, and the save, like, hide and share buttons.

import {documentView, node, renderSource, timeNode} from '../dom.js';
import {backLink} from '../navigation.js';
import {figure, storyActions, storyMeta} from './cards.js';

// Every publisher once, with the time and the headline of its articles. The headline is the link, and paper.css
// stretches it over the row. No summaries: they mostly repeat each other and the one at the top of the page.
function sourceList({sources}) {
  const section = node('section', null, 'sources');
  const heading = node('h2', 'Kaynağından okuyun');
  heading.id = 'sources-title';
  section.setAttribute('aria-labelledby', heading.id);
  section.append(heading);
  const publishers = Map.groupBy(sources, ({publisher}) => publisher);
  if (sources.length > 1) {
    section.append(node('p', publishers.size === sources.length ? publishers.size + ' yayıncı' :
      publishers.size + ' yayıncıdan ' + sources.length + ' haber', 'hint'));
  }
  const list = node('ul');
  for (const [publisher, articles] of publishers) {
    const item = node('li');
    articles.forEach((source, index) => {
      const row = node('div', null, 'source');
      const time = source.published_at ? timeNode(source.published_at, true) : '';
      const title = renderSource(source, source.title);
      // The first row has the name and the time above the headline, the others have the time beside it.
      row.append(...index ? [title, time] : [node('p', publisher, 'source-name'), time, title]);
      item.append(row);
    });
    list.append(item);
  }
  section.append(list);
  return section;
}

// `fallback` is where the link back leads when the page before is unknown.
export function storyView(story, fallback) {
  const view = documentView(story.title);
  view.classList.add('story');
  const meta = storyMeta(story, {note: story.demo && 'Demo'});
  meta.id = 'story-meta';
  // The heading gets the focus, so a screen reader would skip the line above it.
  view.querySelector('h1').setAttribute('aria-describedby', meta.id);
  view.prepend(meta);
  view.append(node('p', story.summary, 'dek'), figure(story) ?? '', sourceList(story), storyActions(story),
    backLink(fallback));
  return view;
}
