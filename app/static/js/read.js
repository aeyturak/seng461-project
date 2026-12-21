// Stories the signed-in reader has opened in this tab. The API stores them but does not return them yet, so the marks
// come from sessionStorage. The list belongs to one account: with any other reader it is dropped.

import {api} from './api.js';
import {user} from './session.js';

const KEY = 'read-stories';

function load() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY));
    if (saved && saved.reader === user?.email) return new Set(saved.ids);
    sessionStorage.removeItem(KEY);
  } catch {
    // The browser blocks storage: nothing is marked.
  }
  return new Set();
}

function save(ids) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({reader: user?.email, ids: [...ids]}));
  } catch {
    // As above.
  }
}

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
