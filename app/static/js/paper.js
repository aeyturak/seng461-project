import {api} from './api.js';
import {dateText, link, node, renderSource, status} from './dom.js';
import {setEditionLabels} from './masthead.js';
import {navigate} from './navigation.js';
import {categories, user} from './session.js';
import {article, figure, storyTitle} from './views/cards.js';

const chatToggle = document.querySelector('#chat-toggle');
const chatDialog = document.querySelector('#edition-chat');
const chatClose = document.querySelector('#chat-close');
const chatEdition = document.querySelector('#chat-edition');
const chatStatus = document.querySelector('#chat-status');
const chatLog = document.querySelector('#chat-log');
const chatForm = document.querySelector('#chat-form');
const chatQuestion = document.querySelector('#chat-question');
const chatSend = chatForm.querySelector('button');
const defaultQuestion = 'Bugünün gelişmeleri nelerdir?';
let chatContext = null;
let chatOpener = null;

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

async function openChat(opener, askDefault = false) {
  const context = chatContext;
  if (!context) return;
  if (!chatDialog.open) {
    chatOpener = opener;
    chatDialog.show();
    chatToggle.setAttribute('aria-expanded', 'true');
    chatClose.focus();
  }
  const ready = await checkChat(context);
  if (ready && context === chatContext && chatDialog.open) {
    if (askDefault) sendChatQuestion(defaultQuestion);
    else if (document.activeElement === chatClose) chatQuestion.focus();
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

async function sendChatQuestion(question) {
  const context = chatContext;
  if (!context?.ready || context.busy || question.length < 3) return;
  context.busy = true;
  chatSend.disabled = true;
  const entry = chatMessage('Sen', 'chat-user');
  entry.append(node('p', question));
  const reply = chatMessage('MyDaily AI');
  const answer = node('div', null, 'answer');
  answer.append(status('Yanıt hazırlanıyor…'));
  reply.append(answer);
  try {
    const edition = context.edition;
    const result = await api('/ai/ask', {method: 'POST', body: {
      edition_id: edition.id, version: edition.version, question
    }});
    answer.replaceChildren();
    if (result.items.length) {
      const list = node('ul');
      for (const item of result.items) {
        const row = node('li', item.text);
        const citations = node('p');
        citations.append(link('Haber', '#haber/' + edition.id + '/' + item.event_id));
        item.sources.forEach((source) => citations.append(' · ', renderSource(source)));
        row.append(citations);
        list.append(row);
      }
      answer.append(list);
    }
    if (result.limitation) answer.append(status(result.limitation));
  } catch (error) {
    answer.replaceChildren(status(error.message, true));
  } finally {
    context.busy = false;
    if (context === chatContext) {
      chatSend.disabled = false;
      const body = chatLog.parentElement;
      body.scrollTop = body.scrollHeight;
    }
  }
}

export function initChat() {
  chatToggle.onclick = () => chatDialog.open ? closeChat() : openChat(chatToggle);
  chatClose.onclick = () => closeChat();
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

function aiPanel(aside) {
  const brief = node('section', null, 'brief');
  const button = node('button', 'Bugünün gelişmelerini sor');
  button.type = 'button';
  button.onclick = () => openChat(button, true);
  brief.append(node('h2', 'Günün Özeti'), node('p', 'Bu sayının haberlerinden kaynaklı bir özet alın.'), button);
  aside.prepend(brief);
}

export function newspaper(edition, category) {
  setChatEdition(edition);
  setEditionLabels(dateText(edition.date), (edition.demo ? 'Demo · ' : '') + 'Sayı ' + edition.version +
    (edition.id ? ' · N° ' + edition.id : ''));
  if (category) {
    const section = node('section', null, 'section');
    const grid = node('div', null, 'story-grid');
    const stories = edition.stories.filter((story) => story.category === category);
    section.append(node('h2', categories[category]), grid);
    if (!stories.length) grid.append(node('p', 'Bu kategoride haber yok.'));
    stories.forEach((story) => grid.append(article(story, edition)));
    return section;
  }
  const [leadStory, ...others] = edition.stories;
  if (!leadStory) return node('p', 'Bu sayı için henüz haber yok.');
  const layout = node('div');
  const front = node('div', null, 'front');
  const lead = node('article', null, 'lead');
  lead.append(node('p', categories[leadStory.category] + ' / Manşet', 'kicker'),
    storyTitle(leadStory, edition, 'h1'), node('p', leadStory.summary, 'dek'));
  if (leadStory.image_url) lead.append(figure(leadStory));
  const aside = node('aside', null, 'side');
  const briefs = node('section', null, 'shorts');
  briefs.append(node('h2', 'Kısa Haberler'));
  others.slice(0, 3).forEach((story) => briefs.append(article(story, edition, 'short-item')));
  if (!others.length) briefs.append(node('p', 'Bu sayıda başka haber yok.'));
  aside.append(briefs);
  aiPanel(aside);
  front.append(lead, aside);
  layout.append(front);
  const sections = [...new Set(['teknoloji', 'ekonomi', 'bilim', 'dunya', ...others.map((story) => story.category)])];
  sections.forEach((slug) => {
    const items = others.filter((story) => story.category === slug);
    if (!items.length) return;
    const section = node('section', null, 'section');
    const sectionTitle = node('h2', categories[slug]);
    const grid = node('div', null, 'story-grid');
    items.forEach((story) => grid.append(article(story, edition)));
    section.append(sectionTitle, grid);
    layout.append(section);
  });
  if (user && edition.id) {
    const tools = node('div', null, 'actions');
    const button = node('button', 'Bugün için yeni sürüm oluştur');
    const feedback = status('');
    button.onclick = async () => {
      button.disabled = true;
      try {
        const next = await api('/editions/today', {method: 'POST'});
        if (button.isConnected) navigate('#sayi/' + next.id);
      } catch (error) {
        feedback.textContent = error.message;
      } finally {
        button.disabled = false;
      }
    };
    tools.append(button, feedback);
    layout.append(tools);
  }
  return layout;
}
