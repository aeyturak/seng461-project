// Entry point: wires page-wide events and renders the first page.

import {initChat} from './chat.js';
import {content} from './dom.js';
import {mayLeave, setRenderer} from './navigation.js';
import {initOffline} from './offline.js';
import {render} from './router.js';
import {initTheme} from './theme.js';

initTheme();
initChat();
initOffline();
document.querySelector('.skip').addEventListener('click', (event) => {
  event.preventDefault();
  content.focus();
});
setRenderer(render);
window.addEventListener('hashchange', () => { if (mayLeave()) render(); });
render();
