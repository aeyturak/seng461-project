// Signed-in profile and category labels; importers read live bindings and change them only through the setters.

export let user = null;
export let categories = {};

export function setUser(profile) {
  user = profile;
}

export function setCategories(labels) {
  categories = labels;
}
