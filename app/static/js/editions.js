// The reader's editions, kept in memory while the page is open: moving between the front page, the categories and the
// stories of an edition asks the server once. Nothing is stored, because the API marks its answers as no-store.

import {api} from './api.js';
import {today} from './dom.js';
import {user} from './session.js';

let requests = new Map();  // Path → the request itself, so two pages that need it at once share it.
let reader = null;
let day = null;

// Signing in, signing out, the end of a session and new interests replace `user`. That empties the memory, and so
// does midnight.
function kept() {
  if (reader !== user || day !== today()) requests = new Map();
  reader = user;
  day = today();
  return requests;
}

function once(path) {
  const memory = kept();
  if (!memory.has(path)) {
    const request = api(path);
    memory.set(path, request);
    request.catch(() => memory.delete(path));  // The next visit asks again.
  }
  return memory.get(path);
}

export const loadEditions = () => once('/editions');
export const loadEdition = (id) => once('/editions/' + Number(id));

// The server makes today's edition when it is first asked for it, so a list from before may not have it.
function keepToday(memory, edition) {
  memory.set('/editions/' + edition.id, Promise.resolve(edition));
  memory.delete('/editions');
}

// Today's edition, or the demo paper for a visitor.
export async function loadToday() {
  const path = user ? '/editions/today' : '/demo';
  const memory = kept();
  const known = memory.has(path);
  const edition = await once(path);
  if (!known && edition.id) keepToday(memory, edition);
  if (edition.date !== today()) memory.delete(path);  // Around midnight, when the clocks of the two sides differ.
  return edition;
}

// Makes a new version of today's edition. `changed` is false when it is still the current one.
export async function refreshToday() {
  const memory = kept();
  const edition = await api('/editions/today', {method: 'POST'});
  keepToday(memory, edition);
  memory.set('/editions/today', Promise.resolve(edition));
  return edition;
}

// Whether it is the last version of today's edition.
export async function isCurrent({id, date}) {
  if (date !== today()) return false;
  const newest = kept().has('/editions/today') ? await loadToday() : (await loadEditions())[0];
  return newest?.id === id;
}

// A demo story for a visitor, who often comes from the demo paper. A shared address may be of an older day.
export async function loadDemoStory(id) {
  const paper = await kept().get('/demo');
  return paper?.stories.find((story) => story.id === Number(id)) ?? once('/demo/stories/' + Number(id));
}

// Saved, liked and hidden belong to the story, in every edition that has it. An edition that is still on its way gets
// the mark when it arrives: its answer may be from before the change.
export function markStory({id}, field, on) {
  for (const request of kept().values()) {
    request.then(({stories = []}) => {
      for (const story of stories) if (story.id === id) story[field] = on;
    }, () => {});
  }
}
