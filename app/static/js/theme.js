// Theme switcher (System / Light / Dark). The choice is kept in localStorage; the inline script in
// index.html applies it before the first paint, this module keeps the page, the switcher and the
// browser bar colour in step afterwards.

const storageKey = 'theme';
const root = document.documentElement;
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const themeColor = document.querySelector('meta[name="theme-color"]');
const picker = document.querySelector('#theme-picker');

function storedTheme() {
  try {
    const theme = localStorage.getItem(storageKey);
    return theme === 'light' || theme === 'dark' ? theme : 'system';
  } catch {
    return 'system';
  }
}

function applyTheme(theme) {
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme;
  const dark = theme === 'dark' || (theme === 'system' && systemDark.matches);
  themeColor.content = dark ? themeColor.dataset.dark : themeColor.dataset.light;
  picker.querySelector(`input[value="${theme}"]`).checked = true;
}

export function initTheme() {
  applyTheme(storedTheme());
  picker.addEventListener('change', (event) => {
    const theme = event.target.value;
    try {
      if (theme === 'system') localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, theme);
    } catch {
      // Storage is blocked: the choice still applies until the page is closed.
    }
    applyTheme(theme);
  });
  // With "System" selected the CSS follows the OS on its own; only the browser bar colour needs a nudge.
  systemDark.addEventListener('change', () => applyTheme(picker.querySelector('input:checked').value));
  // Another tab changed the choice.
  window.addEventListener('storage', (event) => {
    if (event.key === storageKey) applyTheme(storedTheme());
  });
}
