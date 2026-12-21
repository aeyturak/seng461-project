// An AI answer and the text of a failed one, drawn the same way in the chat and in the briefing on the front page.

import {link, node, renderSource} from './dom.js';

// Every item is about one story of the edition: its text, a link with the headline, and the publishers it rests on.
export function renderAnswer(target, edition, {items, limitation}) {
  if (items.length) {
    const list = node('ul');
    for (const item of items) {
      const row = node('li', item.text);
      const story = edition.stories.find(({id}) => id === item.event_id);
      const cited = link(story?.title ?? 'Haberi aç', '#haber/' + edition.id + '/' + item.event_id);
      cited.className = 'cited-story';
      const sources = node('p', null, 'citations');
      sources.append(...item.sources.map((source) => renderSource(source)));
      row.append(cited, sources);
      list.append(row);
    }
    target.append(list);
  }
  // Without items the limitation is the whole answer.
  if (limitation) target.append(node('p', (items.length ? 'Not: ' : '') + limitation, 'limitation'));
}

// A 502 is often the limit on what the model may write in a minute, so trying again at once would fail again.
export function problemText({message, status}) {
  return message + (status === 502 ? ' Bir dakika kadar bekleyip tekrar deneyin.' : '');
}
