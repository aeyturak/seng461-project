// Edition chat dialog (/ai/ask) and the AI briefing on the front page (/editions/{id}/briefing).

import {problemText, renderAnswer} from './answer.js';
import {AI_TIMEOUT, api} from './api.js';
import {editionName, link, node, setStatus, status} from './dom.js';
import {size} from './fields.js';
import {user} from './session.js';

// The limits of Question in app/schemas.py.
const SHORTEST = 3;
const LONGEST = 500;

// Suggested questions. The server looks for their words in the headlines and summaries, all but the most general
// ones, so they name the category and nothing else. There is none for "Gündem", which is one of the general words.
const general = 'Bugünün gelişmeleri nelerdir?';
const topics = {
  dunya: 'Dünyada neler oldu?', ekonomi: 'Ekonomide neler oldu?', spor: 'Spor haberleri neler?',
  saglik: 'Sağlıkta neler oldu?', teknoloji: 'Teknolojide neler oldu?', bilim: 'Bilimde neler oldu?',
  'kultur-sanat': 'Kültür-sanatta neler oldu?'
};

const chatToggle = document.querySelector('#chat-toggle');
const chatDialog = document.querySelector('#edition-chat');
const chatClose = document.querySelector('#chat-close');
const chatEdition = document.querySelector('#chat-edition');
const chatStatus = document.querySelector('#chat-status');
const chatLog = document.querySelector('#chat-log');
const chatBody = chatLog.parentElement;
const chatSuggestions = document.querySelector('#chat-suggestions');
const chatForm = document.querySelector('#chat-form');
const chatQuestion = document.querySelector('#chat-question');
const chatSend = chatForm.querySelector('button');
const chatCount = document.querySelector('#chat-count');
const chatError = document.querySelector('#chat-error');
const wideScreen = matchMedia('(min-width: 640px)');  // The breakpoint in paper.css that makes the chat a side panel.
let chatContext = null;
let chatOpener = null;

// Whether the reader is at the end of the conversation. One who has scrolled up stays there when it grows.
const atEnd = () => chatBody.scrollHeight - chatBody.clientHeight - chatBody.scrollTop < 40;

// An on-screen keyboard covers the page without resizing it, so give the chat the part that stays visible.
// While the reader has zoomed in, that part is only a detail of the page: use the full height then.
function fitChat() {
  const {height, offsetTop, scale} = window.visualViewport;
  const zoomed = scale > 1.01;
  const follow = atEnd();
  chatDialog.style.setProperty('--chat-top', zoomed ? '' : offsetTop + 'px');
  chatDialog.style.setProperty('--chat-height', zoomed ? '' : height + 'px');
  if (follow) chatBody.scrollTop = chatBody.scrollHeight;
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
    chatContext = edition ? {edition, reader, entries: [], waiting: null, ready: false, checking: null} : null;
    chatLog.replaceChildren();
    chatSuggestions.replaceChildren();
    chatStatus.replaceChildren();
    chatForm.hidden = true;
    setQuestion('');
    showBusy(false);
  }
  chatToggle.hidden = !edition;
  if (edition) {
    chatEdition.textContent = (edition.demo ? 'Demo · ' : '') + editionName(edition);
  }
}

export function hideChat() {
  closeChat(false);
  chatToggle.hidden = true;
}

async function checkChat(context) {
  if (!context.reader || !context.edition.id) {
    chatStatus.replaceChildren('Kişisel gazeteniz hakkında soru sormak için ', link('giriş yapın', '#giris'), '.');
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
      if (configured) suggest(context);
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

// Updates the counter and returns whether the question can be sent. `report` also tells the reader why it cannot.
function checkQuestion(report) {
  const length = size(chatQuestion.value.trim());
  const problem = length < SHORTEST ? `Soru en az ${SHORTEST} karakter olmalı.` :
    length > LONGEST ? `Soru en fazla ${LONGEST} karakter olabilir.` : '';
  const shown = report && problem;
  chatCount.textContent = length + '/' + LONGEST;
  chatCount.classList.toggle('over', length > LONGEST);
  setStatus(chatError, shown || '', Boolean(shown));
  chatQuestion.setAttribute('aria-invalid', String(Boolean(shown)));
  return !problem;
}

function setQuestion(text) {
  chatQuestion.value = text;
  checkQuestion(false);
}

// While a reply is on its way the input is read-only, not disabled: it keeps the focus, and a phone that focuses it
// does not open the keyboard over the reply.
function showBusy(busy) {
  chatQuestion.readOnly = busy;
  chatSend.disabled = busy;
  chatSend.setAttribute('aria-busy', String(busy));
  chatSuggestions.hidden = busy;
}

function textButton(label, run, className) {
  const button = node('button', label, className);
  button.type = 'button';
  button.onclick = run;
  return button;
}

// The general question, and one for up to three of the reader's interests, in the order of the edition's stories. A
// question that was already asked is left out.
function suggest({edition, entries}) {
  const present = new Set(edition.stories.filter((story) => !story.hidden).map((story) => story.category));
  const wanted = [...present].filter((slug) => !user.interests.length || user.interests.includes(slug));
  const questions = [general, ...wanted.map((slug) => topics[slug]).filter(Boolean).slice(0, 3)];
  chatSuggestions.replaceChildren(...questions.filter((text) => !entries.some(({question}) => question === text))
    .map((text) => textButton(text, () => ask(text))));
}

function bubble(name, className, content) {
  const box = node('div', null, 'bubble ' + className);
  box.append(node('p', name, 'bubble-name'), content);
  return box;
}

// The reply in its present state: on its way, answered, or failed. The log around it is a live region, so nothing in
// it has a role of its own.
function drawReply(context, entry) {
  const {reply, answer, problem} = entry;
  reply.replaceChildren();
  if (context.waiting === entry) {
    reply.append(node('p', 'Yanıt hazırlanıyor…', 'waiting'),
      textButton('İptal et', () => entry.request.abort(), 'link-button'));
  } else if (answer) {
    renderAnswer(reply, context.edition, answer);
  } else {
    const message = node('p', null, 'status');
    setStatus(message, problem.text, problem.failed);
    reply.append(message);
    if (problem.retry) reply.append(textButton('Tekrar dene', () => send(context, entry)));
  }
}

// Scrolls to the question of an entry with the start of its reply, or to the end when the reply is short.
function showEntry({reply}) {
  chatBody.scrollTop = reply.closest('.exchange').offsetTop;
}

function ask(question) {
  const context = chatContext;
  if (!context?.ready || context.waiting) return;
  const entry = {question, answer: null, problem: null, request: null, reply: node('div', null, 'answer')};
  const exchange = node('div', null, 'exchange');
  exchange.append(bubble('Siz', 'bubble-reader', node('p', question)), bubble('MyDaily AI', 'bubble-ai', entry.reply));
  context.entries.push(entry);
  chatLog.append(exchange);
  send(context, entry);
}

// Sends the question of an entry, the first time or again. Cancelling only ends the wait: the server still finishes
// the answer and counts it towards the hourly limit.
async function send(context, entry) {
  if (context.waiting) return;
  const {edition} = context;
  const request = new AbortController();
  context.waiting = entry;
  entry.request = request;
  showBusy(true);
  chatQuestion.focus();  // The button that sent it is about to disappear.
  drawReply(context, entry);
  showEntry(entry);
  try {
    entry.answer = await api('/ai/ask', {method: 'POST', timeout: AI_TIMEOUT, signal: request.signal, body: {
      edition_id: edition.id, version: edition.version, question: entry.question
    }});
  } catch (error) {
    // Asking again can only help when no answer came or the server failed. The other errors would be the same.
    entry.problem = request.signal.aborted ? {text: 'Yanıtı beklemeyi bıraktınız.', retry: true} :
      {text: problemText(error), failed: true, retry: !error.status || error.status >= 500};
    if (error.status === 429 && context === chatContext && !chatQuestion.value) setQuestion(entry.question);
  }
  context.waiting = null;
  const follow = atEnd();
  const focused = entry.reply.contains(document.activeElement);
  drawReply(context, entry);
  if (context !== chatContext) return;
  showBusy(false);
  suggest(context);
  if (focused) chatQuestion.focus();
  if (follow) showEntry(entry);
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
  chatQuestion.addEventListener('input', () => checkQuestion(false));
  chatForm.onsubmit = (event) => {
    event.preventDefault();
    if (chatContext?.waiting || !checkQuestion(true)) return;
    const question = chatQuestion.value.trim();
    setQuestion('');
    ask(question);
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
      body.replaceChildren(status(problemText(error), true));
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
