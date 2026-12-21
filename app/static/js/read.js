// Stories the signed-in reader has opened in this tab. The API stores them but does not return them yet, so the marks
// come from the tab's own memory.

import {api} from './api.js';
import {user} from './session.js';
import {recall, remember} from './tab-store.js';

const KEY = 'read-stories';
const load = () => new Set(recall(KEY));
const save = (ids) => remember(KEY, [...ids]);

export const isRead = (story) => load().has(story.id);

// Tells the server once per story. `id` is the event, so a new version of the edition does not count as unread.
export function markRead(story) {
  const ids = load();
  if (!user || ids.has(story.id)) return;
  save(ids.add(story.id));
  api('/articles/' + story.article_id + '/interactions', {method: 'POST', body: {action: 'read'}}).catch(() => {
    const kept = load();
    if (kept.delete(story.id)) save(kept);  // Not stored, so the next visit sends it again.
  });
}
