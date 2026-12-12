import { supabaseUrl, supabasePublishableKey } from './config.js';

import { stickerEditor } from './stickers.js?v=sticker-motion';

const get = id => document.getElementById(id);
const editor = get('editor');
const status = get('status');
const storageKey = 'watashi-no-nikki:entries:v1';
const entryColumns = 'id,date,title,body,translation,created_at';
const translationLanguages = { sourceLanguage: 'ko', targetLanguage: 'ja' };
let cloud, user, entries = [], activeId = null, busy = false;

function stickerKey(id) {
  return `watashi-no-nikki:stickers:${user.id}:${id}`;
}

function today() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map(value => String(value).padStart(2, '0')).join('-');
}

function setEditor(entry) {
  activeId = entry?.id ?? null;
  const localStickers = cloud && entry ? localStorage.getItem(stickerKey(entry.id)) : null;
  stickerEditor.load(localStickers ? JSON.parse(localStickers) : entry?.stickers);
  get('date').value = entry?.date ?? today();
  get('title').value = entry?.title ?? '';
  get('body').value = entry?.body ?? '';
  get('translation').value = entry?.translation ?? '';
  get('editor-heading').textContent = entry ? '일기 수정' : '일기 쓰기';
  get('cancel').hidden = get('remove').hidden = !entry;
}

function render() {
  get('entries').replaceChildren();
  get('empty').hidden = entries.length > 0;
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at));
  for (const entry of sorted) {
    const li = document.createElement('li');
    const button = document.createElement('button');
    const date = document.createElement('time');
    button.className = 'entry';
    date.dateTime = entry.date;
    date.textContent = entry.date.replaceAll('-', '/');
    button.append(date, entry.title || '제목 없음');
    button.onclick = () => {
      if (busy) return;
      setEditor(entry);
      get('editor-heading').scrollIntoView({ block: 'nearest' });
      get('title').focus({ preventScroll: true });
    };
    li.append(button);
    get('entries').append(li);
  }
}

async function run(action, errorMessage) {
  if (busy) return;
  busy = true;
  for (const element of document.querySelectorAll('button, #sticker-character')) element.disabled = true;
  status.textContent = '';
  try {
    await action();
  } catch {
    status.textContent = errorMessage;
  } finally {
    busy = false;
    for (const element of document.querySelectorAll('button, #sticker-character')) element.disabled = false;
  }
}

function check(result) {
  if (result.error) throw result.error;
  return result.data;
}

async function showSession(session) {
  user = session?.user;
  const owner = user?.id;
  get('logout').hidden = !owner;
  get('workspace').hidden = Boolean(cloud);
  get('auth').hidden = !cloud || Boolean(owner);
  setEditor();
  if (cloud && !owner) {
    entries = [];
    render();
    return;
  }
  const loaded = cloud
    ? check(await cloud.from('diary_entries').select(entryColumns).eq('user_id', owner))
    : JSON.parse(localStorage.getItem(storageKey) ?? '[]');
  if (owner !== user?.id) return;
  entries = loaded;
  render();
  get('workspace').hidden = false;
}

async function saveEntry(fields, existing, owner) {
  let saved;
  if (cloud) {
    const query = existing
      ? cloud.from('diary_entries').update(fields).eq('id', existing.id).eq('user_id', owner)
      : cloud.from('diary_entries').insert({ ...fields, user_id: owner });
    saved = check(await query.select(entryColumns).single());
  } else {
    saved = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...existing, ...fields };
  }
  if (owner !== user?.id) return;
  const current = cloud ? entries : JSON.parse(localStorage.getItem(storageKey) ?? '[]');
  const updated = [...current.filter(entry => entry.id !== saved.id), saved];
  if (!cloud) localStorage.setItem(storageKey, JSON.stringify(updated));
  entries = updated;
  render();
  return saved;
}

editor.onsubmit = event => {
  event.preventDefault();
  const body = get('body').value.trim();
  if (!body) {
    status.textContent = '일기 내용을 써 주세요.';
    get('body').focus();
    return;
  }
  void run(async () => {
    const existing = entries.find(entry => entry.id === activeId);
    const owner = user?.id;
    const written = get('translation').value.trim();
    const translation = existing?.body !== body && written === (existing?.translation ?? '') ? '' : written;
    const fields = { date: get('date').value, title: get('title').value.trim(), body, translation };
    const stickers = stickerEditor.read();
    if (!cloud) fields.stickers = stickers;
    // Start language-pack setup during the save gesture so Chrome can authorize its download.
    const setup = !translation && globalThis.Translator
      ? Promise.resolve().then(() => Translator.create(translationLanguages)).catch(() => null)
      : null;
    const inputs = editor.querySelectorAll('input, textarea');
    for (const input of inputs) input.readOnly = true;
    let translator;
    try {
      const saved = await saveEntry(fields, existing, owner);
      if (!saved) return;
      if (cloud) localStorage.setItem(stickerKey(saved.id), JSON.stringify(stickers));
      setEditor(saved);
      if (!setup) {
        status.textContent = translation ? '일기를 저장했어요.' : '일기를 저장했어요. 이 브라우저는 자동 번역을 지원하지 않아요.';
        return;
      }
      status.textContent = '일기를 저장했어요. 일본어로 번역하는 중이에요.';
      try {
        translator = await setup;
        if (!translator) throw new Error('Translator unavailable');
        const translated = (await translator.translate(body)).trim();
        if (!translated || owner !== user?.id) return;
        const withTranslation = await saveEntry({ translation: translated }, saved, owner);
        if (withTranslation) {
          setEditor(withTranslation);
          status.textContent = '일기와 일본어 번역을 저장했어요.';
        }
      } catch {
        status.textContent = '일기는 저장했어요. 자동 번역을 완료하지 못했어요.';
      }
    } finally {
      for (const input of inputs) input.readOnly = false;
      if (translator) translator.destroy();
      else if (setup) void setup.then(unused => unused?.destroy());
    }
  }, '저장하지 못했어요. 다시 시도해 주세요.');
};

get('cancel').onclick = () => setEditor();
get('remove').onclick = () => {
  if (!activeId || !confirm('이 일기를 삭제할까요?')) return;
  void run(async () => {
    const id = activeId;
    const owner = user?.id;
    if (cloud) check(await cloud.from('diary_entries').delete().eq('id', id).eq('user_id', owner));
    if (owner !== user?.id) return;
    const updated = entries.filter(entry => entry.id !== id);
    if (cloud) localStorage.removeItem(stickerKey(id));
    else localStorage.setItem(storageKey, JSON.stringify(updated));
    entries = updated;
    render();
    setEditor();
    status.textContent = '일기를 삭제했어요.';
  }, '삭제하지 못했어요. 다시 시도해 주세요.');
};

get('login').onsubmit = event => {
  event.preventDefault();
  void run(async () => {
    check(await cloud.auth.signInWithOtp({
      email: get('email').value.trim(),
      options: { emailRedirectTo: new URL('./', location.href).href, shouldCreateUser: false }
    }));
    status.textContent = '이메일로 받은 링크를 열어 주세요.';
  }, '이메일을 보내지 못했어요. 등록한 이메일 주소를 확인해 주세요.');
};

get('logout').onclick = () => void run(async () => {
  check(await cloud.auth.signOut());
}, '로그아웃하지 못했어요.');

try {
  if (supabaseUrl && supabasePublishableKey) {
    const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2.49.4');
    cloud = createClient(supabaseUrl, supabasePublishableKey);
    cloud.auth.onAuthStateChange((event, session) => {
      if (!['INITIAL_SESSION', 'SIGNED_IN', 'SIGNED_OUT'].includes(event)) return;
      if (event !== 'INITIAL_SESSION' && user?.id === session?.user?.id) return;
      setTimeout(() => showSession(session).catch(() => {
        status.textContent = '일기를 불러오지 못했어요. 페이지를 다시 열어 주세요.';
      }), 0);
    });
  } else {
    get('mode').hidden = false;
    await showSession();
  }
} catch {
  status.textContent = '일기장을 열지 못했어요. 페이지를 다시 열어 주세요.';
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    // The online diary remains available when offline installation is unavailable.
  });
}
