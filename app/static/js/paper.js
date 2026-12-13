'use strict';

const content = document.querySelector('#content');
const dateLabel = document.querySelector('#paper-date');
const editionLabel = document.querySelector('#edition-label');
const account = document.querySelector('#account');
const menu = document.querySelector('#categories');
const dateFormat = new Intl.DateTimeFormat('tr-TR', {dateStyle: 'full', timeZone: 'Europe/Istanbul'});
const timestampFormat = new Intl.DateTimeFormat('tr-TR', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Istanbul'
});
const photoPage = 'https://commons.wikimedia.org/wiki/File:Istanbul,_Turkey_Bosporus.jpg';
let user = null;
let categories = {};
let revision = 0;

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text != null) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function link(label, href, external = false) {
  const anchor = node('a', label);
  anchor.href = href;
  if (external) {
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
  }
  return anchor;
}

function dateText(value) {
  return dateFormat.format(new Date(value + 'T12:00:00+03:00'));
}

function status(text, alert = false) {
  const element = node('p', text, 'status');
  element.setAttribute('role', alert ? 'alert' : 'status');
  return element;
}

async function api(path, options = {}) {
  const {method = 'GET', body} = options;
  const response = await fetch('/api/v1' + path, {
    method,
    ...(body === undefined ? {} : {
      headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)
    })
  });
  if (response.status === 204) return;
  if (!response.ok) {
    const problem = await response.json().catch(() => ({}));
    const error = new Error(typeof problem.detail === 'string' ? problem.detail :
      response.status === 422 ? 'Girilen bilgileri kontrol edin.' : 'İşlem tamamlanamadı.');
    error.code = response.status;
    throw error;
  }
  return response.json();
}

function navigate(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

function masthead(route, category, editionId) {
  account.replaceChildren();
  const items = user
    ? [['Gazetem', 'gazete'], ['Arşiv', 'arsiv'], ['Kaydedilenler', 'kaydedilenler'], ['İlgi alanlarım', 'tercihler']]
    : [['Giriş yap', 'giris'], ['Kayıt ol', 'kayit']];
  items.forEach(([label, slug]) => {
    const item = link(label, '#' + slug);
    if (slug === route) item.setAttribute('aria-current', 'page');
    account.append(item);
  });
  if (user) {
    const logout = node('button', 'Çıkış', 'link-button');
    logout.onclick = async () => {
      try {
        await api('/auth/logout', {method: 'POST'});
        user = null;
        navigate('#gazete');
      } catch (error) {
        content.prepend(status(error.message, true));
      }
    };
    account.append(logout);
  }
  menu.replaceChildren();
  for (const [slug, label] of Object.entries({'': 'Ön Sayfa', ...categories})) {
    const front = editionId ? '#sayi/' + editionId : '#gazete';
    const categoryPath = '#kategori/' + slug + (editionId ? '/' + editionId : '');
    const item = link(label, slug ? categoryPath : front);
    if (slug === category || (!slug && ['gazete', 'sayi'].includes(route))) {
      item.setAttribute('aria-current', 'page');
    }
    menu.append(item);
  }
}

function figure(story) {
  const frame = node('figure');
  const src = new URL(story.image_url, location.origin);
  if (src.origin !== location.origin && src.protocol !== 'https:') return frame;
  const image = node('img');
  image.alt = story.demo ? 'İstanbul Boğazı’nda kıyıya uzanan şehir manzarası' : story.title;
  image.src = src.href;
  image.addEventListener('error', () => {
    image.remove();
    frame.prepend(node('p', 'Fotoğraf yüklenemedi.', 'status'));
  });
  const caption = node('figcaption');
  if (story.demo) {
    caption.append(link(story.image_credit, photoPage, true), ' · ',
      link('Lisans', 'https://creativecommons.org/licenses/by/2.0/', true));
  } else {
    caption.textContent = story.image_credit;
  }
  frame.append(image, caption);
  return frame;
}

function storyPath(story, edition) {
  if (edition?.id) return '#haber/' + edition.id + '/' + story.id;
  if (edition) return '#demo-haber/' + story.id;
  return '#kayitli-haber/' + story.id + '/' + story.article_id;
}

function storyTitle(story, edition, tag) {
  const title = node(tag);
  const anchor = link(story.title, storyPath(story, edition));
  anchor.className = 'headline-link';
  title.append(anchor);
  return title;
}

function article(story, edition, className) {
  const item = node('article', null, className);
  item.append(node('p', categories[story.category], 'kicker'), storyTitle(story, edition, 'h3'),
    node('p', story.summary));
  return item;
}

function renderSource(source, label = source.publisher) {
  try {
    const url = new URL(source.url, location.origin);
    if (['http:', 'https:'].includes(url.protocol)) return link(label, url.href, true);
  } catch {
    // Keep the source title readable if its URL is malformed.
  }
  return node('span', label);
}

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

function setChatEdition(edition) {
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

function aiPanel(aside) {
  const brief = node('section', null, 'brief');
  const button = node('button', 'Bugünün gelişmelerini sor');
  button.type = 'button';
  button.onclick = () => openChat(button, true);
  brief.append(node('h2', 'Günün Özeti'), node('p', 'Bu sayının haberlerinden kaynaklı bir özet alın.'), button);
  aside.prepend(brief);
}

function newspaper(edition, category) {
  setChatEdition(edition);
  dateLabel.textContent = dateText(edition.date);
  editionLabel.textContent = (edition.demo ? 'Demo · ' : '') + 'Sayı ' + edition.version +
    (edition.id ? ' · N° ' + edition.id : '');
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

function documentView(title) {
  const view = node('section', null, 'document');
  view.append(node('h1', title));
  return view;
}

function inputField(label, options) {
  const field = node('label', label);
  const input = node('input');
  Object.assign(input, options);
  field.append(input);
  return [field, input];
}

function authView(register) {
  const view = documentView(register ? 'Kayıt Ol' : 'Giriş Yap');
  const form = node('form', null, 'stack');
  const [emailField, email] = inputField('E-posta', {type: 'email', required: true, autocomplete: 'email'});
  const [passwordField, password] = inputField('Şifre', {
    type: 'password', required: true, minLength: 8, maxLength: 128,
    autocomplete: register ? 'new-password' : 'current-password'
  });
  const button = node('button', register ? 'Kayıt ol' : 'Giriş yap');
  const feedback = status('');
  form.append(emailField, passwordField, button, feedback);
  view.append(form);
  if (!register) {
    view.append(node('p', 'Demo hesapları: teknoloji@example.test veya ekonomi@example.test'));
    view.append(node('p', 'Demo şifresi: DemoGazete2026!'));
  }
  form.onsubmit = async (event) => {
    event.preventDefault();
    button.disabled = true;
    feedback.textContent = 'İşleniyor…';
    try {
      user = await api('/auth/' + (register ? 'register' : 'login'), {
        method: 'POST', body: {email: email.value, password: password.value}
      });
      navigate('#tercihler');
    } catch (error) {
      feedback.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  };
  return view;
}

function preferencesView(profile) {
  const view = documentView('İlgi Alanlarım');
  const form = node('form', null, 'stack');
  const fieldset = node('fieldset');
  fieldset.append(node('legend', 'Takip ettiğiniz kategoriler'));
  const choices = node('div', null, 'checks');
  Object.entries(categories).forEach(([slug, label]) => {
    const option = node('label');
    const check = node('input');
    Object.assign(check, {type: 'checkbox', value: slug, checked: profile.interests.includes(slug)});
    option.append(check, ' ' + label);
    choices.append(option);
  });
  fieldset.append(choices);
  const [field, words] = inputField('Anahtar kelimeler (virgülle ayırın)', {
    type: 'text', value: profile.keywords.join(', '), placeholder: 'Örn. Galatasaray, yapay zekâ'
  });
  const button = node('button', 'Kaydet ve gazeteyi aç');
  const feedback = status('');
  form.append(fieldset, field, button, feedback);
  view.append(form);
  form.onsubmit = async (event) => {
    event.preventDefault();
    button.disabled = true;
    try {
      user = await api('/preferences', {method: 'PUT', body: {
        interests: Array.from(choices.querySelectorAll(':checked'), (option) => option.value),
        keywords: words.value.split(',').map((word) => word.trim()).filter(Boolean)
      }});
      navigate('#gazete');
    } catch (error) {
      feedback.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  };
  return view;
}

function storyView(story, editionId, saveId) {
  const view = documentView(story.title);
  view.prepend(node('p', (story.demo ? 'Demo · ' : '') + categories[story.category], 'kicker'));
  view.append(node('p', story.summary, 'dek'));
  if (story.image_url) view.append(figure(story));
  view.append(node('h2', 'Yayıncılar ve kaynaklar'));
  const entries = node('ul', null, 'entries');
  for (const source of story.sources) {
    const item = node('li');
    item.append(node('p', source.publisher, 'meta'), renderSource(source, source.title));
    if (source.published_at) item.append(node('time', timestampFormat.format(new Date(source.published_at))));
    if (source.summary && source.summary !== story.summary) item.append(node('p', source.summary));
    entries.append(item);
  }
  view.append(entries);
  if (user) {
    const actions = node('div', null, 'actions');
    const feedback = status('');
    const button = node('button', saveId ? 'Kaydı kaldır' : 'Haberi kaydet');
    button.onclick = async () => {
      button.disabled = true;
      try {
        if (saveId) {
          await api('/saved/' + saveId, {method: 'DELETE'});
          navigate('#kaydedilenler');
        } else {
          await api('/articles/' + story.article_id + '/interactions', {method: 'POST', body: {action: 'save'}});
          feedback.textContent = 'Haber kaydedildi.';
        }
      } catch (error) {
        feedback.textContent = error.message;
      } finally {
        button.disabled = false;
      }
    };
    actions.append(button, feedback);
    view.append(actions);
  }
  view.append(link('Gazeteye dön', editionId ? '#sayi/' + editionId : '#gazete'));
  return view;
}

function archiveView(editions) {
  const view = documentView('Gazete Arşivi');
  const list = node('ul', null, 'entries');
  if (!editions.length) view.append(node('p', 'Arşivde henüz sayı yok.'));
  for (const edition of editions) {
    const item = node('li');
    item.append(node('p', dateText(edition.date) + ' · Sürüm ' + edition.version, 'meta'),
      link(edition.headline || 'Gazeteyi aç', '#sayi/' + edition.id));
    list.append(item);
  }
  view.append(list);
  return view;
}

async function render() {
  const current = ++revision;
  const [route, first, second] = location.hash.slice(1).split('/');
  if (route === 'content') return;
  if (!['', 'gazete', 'sayi', 'kategori'].includes(route)) setChatEdition(null);
  else {
    closeChat(false);
    chatToggle.hidden = true;
  }
  const editionId = route === 'sayi' || route === 'haber' ? first : route === 'kategori' ? second : null;
  masthead(route || 'gazete', route === 'kategori' ? first : undefined, editionId);
  editionLabel.textContent = 'Kişisel gazeteniz';
  dateLabel.textContent = 'Günlük gazete';
  content.replaceChildren(status('Yükleniyor…'));
  let view;
  try {
    if (['giris', 'kayit'].includes(route)) view = authView(route === 'kayit');
    else if (!user && (editionId || ['tercihler', 'arsiv', 'kaydedilenler', 'kayitli-haber'].includes(route))) {
      view = authView(false);
    } else if (route === 'tercihler') view = preferencesView(await api('/preferences'));
    else if (route === 'arsiv') view = archiveView(await api('/editions'));
    else if (route === 'kaydedilenler') {
      const stories = await api('/saved');
      view = documentView('Kaydedilen Haberler');
      const list = node('div', null, 'entries');
      stories.forEach((story) => list.append(article(story, null, 'short-item')));
      view.append(stories.length ? list : node('p', 'Henüz kaydedilmiş haber yok.'));
    } else if (route === 'haber' || route === 'demo-haber' || route === 'kayitli-haber') {
      const path = route === 'haber' ? '/editions/' + first + '/stories/' + second :
        route === 'demo-haber' ? '/demo/stories/' + first : '/stories/' + first;
      const story = await api(path);
      if (current !== revision) return;
      view = storyView(story, route === 'haber' ? first : null, route === 'kayitli-haber' ? second : null);
      if (user) api('/articles/' + story.article_id + '/interactions', {
        method: 'POST', body: {action: 'read'}
      }).catch(() => {});
    } else {
      const edition = await api(editionId ? '/editions/' + editionId : user ? '/editions/today' : '/demo');
      if (current !== revision) return;
      view = newspaper(edition, route === 'kategori' && Object.hasOwn(categories, first) ? first : null);
    }
  } catch (error) {
    if (current !== revision) return;
    if (error.code === 401 && user) {
      user = null;
      navigate('#giris');
      return;
    }
    setChatEdition(null);
    view = status(error.message === 'Failed to fetch' ? 'Bağlantı kurulamadı. Tekrar deneyin.' : error.message, true);
  }
  if (current === revision) {
    content.replaceChildren(view);
    content.focus();
  }
}

document.querySelector('.skip').addEventListener('click', (event) => {
  event.preventDefault();
  content.focus();
});
window.addEventListener('hashchange', render);
Promise.all([api('/categories'), api('/preferences').catch((error) => {
  if (error.code === 401) return null;
  throw error;
})]).then(([labels, profile]) => {
  categories = labels;
  user = profile;
  render();
}).catch(() => content.replaceChildren(status('Gazete yüklenemedi. Sayfayı yenileyin.', true)));
