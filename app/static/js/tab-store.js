// What this tab remembers for the signed-in reader, in sessionStorage. It belongs to one account: with any other
// reader, or with nobody signed in, it is dropped.

import {user} from './session.js';

export function recall(key) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key));
    if (saved && user && saved.reader === user.email) return saved.data;
    sessionStorage.removeItem(key);
  } catch {
    // The browser blocks storage: nothing is remembered.
  }
  return null;
}

export function remember(key, data) {
  try {
    sessionStorage.setItem(key, JSON.stringify({reader: user.email, data}));
  } catch {
    // As above, or the storage is full.
  }
}
