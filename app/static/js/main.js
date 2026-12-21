// Entry point: wires page-wide events, then loads categories and the session before the first render.

import {api} from './api.js';
import {initChat} from './chat.js';
import {content, status} from './dom.js';
import {setRenderer} from './navigation.js';
import {render} from './router.js';
import {setCategories, setUser} from './session.js';
import {initTheme} from './theme.js';

initTheme();
initChat();
document.querySelector('.skip').addEventListener('click', (event) => {
  event.preventDefault();
  content.focus();
});
setRenderer(render);
window.addEventListener('hashchange', render);
Promise.all([api('/categories'), api('/preferences').catch((error) => {
  if (error.status === 401) return null;
  throw error;
})]).then(([labels, profile]) => {
  setCategories(labels);
  setUser(profile);
  render();
}).catch(() => content.replaceChildren(status('Gazete yüklenemedi. Sayfayı yenileyin.', true)));
