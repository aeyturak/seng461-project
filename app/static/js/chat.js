// Edition chat dialog (/ai/ask) and the AI briefing on the front page (/editions/{id}/briefing).

import {AI_TIMEOUT, api} from './api.js';
import {dateText, link, node, renderSource, status} from './dom.js';
import {user} from './session.js';

const chatToggle = document.querySelector('#chat-toggle');
const chatDialog = document.querySelector('#edition-chat');
const chatClose = document.querySelector('#chat-close');
const chatEdition = document.querySelector('#chat-edition');
const chatStatus = document.querySelector('#chat-status');
const chatLog = document.querySelector('#chat-log');
const chatForm = document.querySelector('#chat-form');
const chatQuestion = document.querySelector('#chat-question');
const chatSend = chatForm.querySelector('button');
const wideScreen = matchMedia('(min-width: 640px)');  // The breakpoint in paper.css that makes the chat a side panel.
let chatContext = null;
let chatOpener = null;

// An on-screen keyboard covers the page without resizing it, so give the chat the part that stays visible.
// While the reader has zoomed in, that part is only a detail of the page: use the full height then.
function fitChat() {
  const {height, offsetTop, scale} = window.visualViewport;
  const zoomed = scale > 1.01;
  chatDialog.style.setProperty('--chat-top', zoomed ? '' : offsetTop + 'px');
  chatDialog.style.setProperty('--chat-height', zoomed ? '' : height + 'px');
  if (document.activeElement === chatQuestion) chatLog.parentElement.scrollTop = chatLog.parentElement.scrollHeight;
}

function closeChat(restoreFocus = true) {
  if (!chatDialog.open) return;
  chatDialog.close();
  chatToggle.setAttribute('aria-expanded', 'false');
  if (restoreFocus && chatOpener?.isConnected) chatOpener.focus();
}

export function setChatEdition(edition) {
  const reader = user?.email ?? null;
  const previous = chatContext;
  if (!edition || !previous || previous.edition.id !== edition.id ||
      previous.edition.version !== edition.version || previous.reader !== reader) {
    closeChat(false);
    chatContext = edition ? {edition, reader, busy: false, ready: false, checking: null} : null;
    chatLog.replaceChildren();
    chatQuestion.value = '';
    chatStatus.replaceChildren();
    chatForm.hidden = true;
    chatSend.disabled = false;
    chatSend.removeAttribute('aria-busy');
  }
  chatToggle.hidden = !edition;
  if (edition) {
    chatEdition.textContent = (edition.demo ? 'Demo · ' : '') +
      dateText(edition.date) + ' · Sürüm ' + edition.version;
  }
}

export function hideChat() {
  closeChat(false);
  chatToggle.hidden = true;
}

async function checkChat(context) {
  if (!context.reader || !context.edition.id) {
    chatStatus.replaceChildren('Kişisel gazeten hakkında soru sormak için ', link('giriş yap', '#giris'), '.');
    return false;
  }
  if (context.ready) return true;
  if (!context.checking) {
    chatStatus.textContent = 'Servis durumu kontrol ediliyor…';
    context.checking = api('/ai/status').then(({configured}) => {
      if (context !== chatContext) return false;
      context.ready = configured;
      chatForm.hidden = !configured;
      chatStatus.textContent = configured ? 'Yanıtlar açık gazete sayısının kaynaklarına dayanır.' :
        'Yapay zekâ servisi yapılandırılmadı.';
      return configured;
    }).catch((error) => {
      if (context === chatContext) chatStatus.textContent = error.message;
      return false;
    }).finally(() => { context.checking = null; });
  }
  return context.checking;
}

async function openChat(opener) {
  const context = chatContext;
  if (!context) return;
  if (!chatDialog.open) {
    chatOpener = opener;
    fitChat();
    // On a phone the chat covers the page, so the page behind it must not scroll or take focus.
    if (wideScreen.matches) chatDialog.show();
    else chatDialog.showModal();
    chatToggle.setAttribute('aria-expanded', 'true');
    chatClose.focus();
  }
  const ready = await checkChat(context);
  if (ready && context === chatContext && chatDialog.open) {
    if (document.activeElement === chatClose) chatQuestion.focus();
  }
}

function chatMessage(label, className) {
  const message = node('div', null, className);
  message.append(node('p', label, 'kicker'));
  chatLog.append(message);
  const body = chatLog.parentElement;
  body.scrollTop = body.scrollHeight;
  return message;
}

function renderAnswer(target, edition, result) {
  if (result.items.length) {
    const list = node('ul');
    for (const item of result.items) {
      const row = node('li', item.text);
      const citations = node('p', null, 'citations');
      citations.append(link('Haber', '#haber/' + edition.id + '/' + item.event_id));
      item.sources.forEach((source) => citations.append(' · ', renderSource(source)));
      row.append(citations);
      list.append(row);
    }
    target.append(list);
  }
  if (result.limitation) target.append(status(result.limitation));
}

async function sendChatQuestion(question) {
  const context = chatContext;
  if (!context?.ready || context.busy || question.length < 3) return;
  context.busy = true;
  chatSend.disabled = true;
  chatSend.setAttribute('aria-busy', 'true');
  const entry = chatMessage('Sen', 'chat-user');
  entry.append(node('p', question));
  const reply = chatMessage('MyDaily AI');
  const answer = node('div', null, 'answer');
  answer.append(status('Yanıt hazırlanıyor…'));
  reply.append(answer);
  try {
    const edition = context.edition;
    const result = await api('/ai/ask', {method: 'POST', timeout: AI_TIMEOUT, body: {
      edition_id: edition.id, version: edition.version, question
    }});
    answer.replaceChildren();
    renderAnswer(answer, edition, result);
  } catch (error) {
    answer.replaceChildren(status(error.message, true));
  } finally {
    context.busy = false;
    if (context === chatContext) {
      chatSend.disabled = false;
      chatSend.removeAttribute('aria-busy');
      const body = chatLog.parentElement;
      body.scrollTop = body.scrollHeight;
    }
  }
}

export function initChat() {
  chatToggle.onclick = () => chatDialog.open ? closeChat() : openChat(chatToggle);
  chatClose.onclick = () => closeChat();
  // Also covers a close by the browser itself, such as the back gesture on Android.
  chatDialog.addEventListener('close', () => chatToggle.setAttribute('aria-expanded', 'false'));
  for (const type of ['resize', 'scroll']) {
    window.visualViewport.addEventListener(type, () => { if (chatDialog.open) fitChat(); });
  }
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && chatDialog.open) {
      event.preventDefault();
      closeChat();
    }
  });
  chatForm.onsubmit = (event) => {
    event.preventDefault();
    const question = chatQuestion.value.trim();
    if (question.length < 3 || chatContext?.busy) return;
    chatQuestion.value = '';
    sendChatQuestion(question);
  };
}

// Briefings already requested on this page, so moving between views does not ask the model again.
const briefings = new Map();

function loadBriefing(edition) {
  if (!briefings.has(edition.id)) {
    const request = api('/editions/' + edition.id + '/briefing', {timeout: AI_TIMEOUT});
    briefings.set(edition.id, request);
    request.catch(() => briefings.delete(edition.id));
  }
  return briefings.get(edition.id);
}

// On a phone the briefing starts with two items, so the lead story stays near the top of the page (paper.css hides
// the others). From 640px every item is visible and the button is hidden.
function shorten(list) {
  if (!list || list.children.length < 3) return;
  const more = node('button', 'Devamını göster', 'link-button brief-more');
  more.type = 'button';
  more.setAttribute('aria-expanded', 'false');
  more.onclick = () => {
    const expanded = list.classList.toggle('expanded');
    more.textContent = expanded ? 'Daha az göster' : 'Devamını göster';
    more.setAttribute('aria-expanded', String(expanded));
  };
  list.after(more);
}

// "Günün Özeti": the AI briefing, shown above the lead story.
export function briefingPanel(edition) {
  const panel = node('section', null, 'brief');
  const body = node('div', null, 'brief-body');
  const heading = node('h2', 'Günün Özeti');
  heading.id = 'brief-title';
  panel.setAttribute('aria-labelledby', heading.id);
  const header = node('div', null, 'brief-header');
  header.append(heading);
  panel.append(header, body);
  if (!user || !edition.id) {
    const text = node('p', 'Yapay zekânın hazırladığı kaynaklı gündem özeti için ');
    text.append(link('giriş yapın', '#giris'), '.');
    body.append(text);
    return panel;
  }
  const ask = node('button', 'Bu sayıya soru sor');
  ask.type = 'button';
  ask.onclick = () => openChat(ask);
  header.append(ask);
  const load = async () => {
    body.replaceChildren(status('Yapay zekâ özeti hazırlanıyor…'));
    try {
      const {configured} = await api('/ai/status');
      if (!configured) {
        body.replaceChildren(node('p', 'Yapay zekâ servisi yapılandırılmadığı için özet gösterilemiyor.'));
        return;
      }
      const result = await loadBriefing(edition);
      body.replaceChildren();
      renderAnswer(body, edition, result);
      shorten(body.querySelector('ul'));
    } catch (error) {
      body.replaceChildren(status(error.message, true));
      if (error.status === 429) return;  // The hourly limit: the message says how long to wait.
      const retry = node('button', 'Tekrar dene');
      retry.type = 'button';
      retry.onclick = load;
      body.append(retry);
    }
  };
  load();
  return panel;
}
