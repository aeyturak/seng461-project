// Signed-in profile and category labels; importers read live bindings and change them only through the setters.

import {navigate} from './navigation.js';

export let user = null;
export let categories = {};
export let sessionEnded = false;  // The login page then says why the reader has to sign in again.

export function setUser(profile) {
  user = profile;
  sessionEnded = false;
}

export function setCategories(labels) {
  categories = labels;
}

// The server no longer accepts the session of the signed-in reader.
export function endSession() {
  user = null;
  sessionEnded = true;
  navigate('#giris');
}
