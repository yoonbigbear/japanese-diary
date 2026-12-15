import { supabaseUrl, supabasePublishableKey } from './config.js';

import { stickerEditor } from './stickers.js?v=stickers-v5';

const get = id => document.getElementById(id);
const editor = get('editor');
const status = get('status');
const saveStatus = get('save-status');
const storageKey = 'watashi-no-nikki:entries:v1';
const entryColumns = 'id,date,title,body,translation,created_at';
const translationLanguages = { sourceLanguage: 'ko', targetLanguage: 'ja' };
const translationTimeoutMs = 15000;
let cloud, user, entries = [], activeId = null, busy = false, translationJob = 0;

function stickerKey(id) {
  return `watashi-no-nikki:stickers:${user.id}:${id}`;
}

function setStatus(message, isError = false) {
  for (const element of [status, saveStatus]) {
    if (!element) continue;
    element.textContent = message;
    element.classList.toggle('is-error', Boolean(message && isError));
  }
}

function today() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map(value => String(value).padStart(2, '0')).join('-');
}

function makeId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  if (globalThis.crypto?.getRandomValues) {
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function storageAccessError(cause) {
  const error = new Error('Storage access failed', { cause });
  error.userMessage = '브라우저 저장소에 접근할 수 없어요. 시크릿 모드나 인앱 브라우저에서는 저장이 제한될 수 있어요.';
  return error;
}

function readLocalEntries() {
  let raw;
  try {
    raw = localStorage.getItem(storageKey);
  } catch (cause) {
    throw storageAccessError(cause);
  }
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalEntries(updated) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(updated));
  } catch (cause) {
    const error = new Error('Storage write failed', { cause });
    error.userMessage = cause?.name === 'QuotaExceededError'
      ? '기기 저장 공간이 부족해서 일기를 저장하지 못했어요.'
      : '브라우저 저장소에 저장할 수 없어요. 시크릿 모드나 인앱 브라우저에서는 저장이 제한될 수 있어요.';
    throw error;
  }
}

function readLocalStickers(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function withTimeout(promise, ms) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Timed out')), ms);
    })
  ]).finally(() => clearTimeout(timer));
}

function setEditor(entry) {
  activeId = entry?.id ?? null;
  const localStickers = cloud && entry ? readLocalStickers(stickerKey(entry.id)) : null;
  stickerEditor.load(localStickers ?? entry?.stickers);
  get('date').value = entry?.date || today();
  get('title').value = entry?.title ?? '';
  get('body').value = entry?.body ?? '';
  get('translation').value = entry?.translation ?? '';
  get('editor-heading').textContent = entry ? '일기 수정' : '일기 쓰기';
  get('cancel').hidden = get('remove').hidden = !entry;
}

function render() {
  get('entries').replaceChildren();
  get('empty').hidden = entries.length > 0;
  const sorted = [...entries].sort((a, b) =>
    (b.date ?? '').localeCompare(a.date ?? '') || (b.created_at ?? '').localeCompare(a.created_at ?? '')
  );
  for (const entry of sorted) {
    const li = document.createElement('li');
    const button = document.createElement('button');
    const date = document.createElement('time');
    const entryDate = entry.date ?? '';
    button.className = 'entry';
    date.dateTime = entryDate;
    date.textContent = entryDate.replaceAll('-', '/');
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
  setStatus('');
  try {
    await action();
  } catch (error) {
    console.error(error);
    setStatus(error?.userMessage || errorMessage, true);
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
  translationJob += 1;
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
    : readLocalEntries();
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
    saved = { id: makeId(), created_at: new Date().toISOString(), ...existing, ...fields };
  }
  if (owner !== user?.id) return;
  const current = cloud ? entries : readLocalEntries();
  const updated = [...current.filter(entry => entry.id !== saved.id), saved];
  if (!cloud) writeLocalEntries(updated);
  entries = updated;
  render();
  return saved;
}

function startTranslatorSetup() {
  try {
    return Promise.resolve(Translator.create(translationLanguages)).catch(() => null);
  } catch {
    return null;
  }
}

async function runBackgroundTranslation(setup, saved, body, owner, jobId) {
  let translator = null;
  try {
    try {
      translator = await withTimeout(setup, translationTimeoutMs);
    } catch {
      void setup.then(late => late?.destroy?.()).catch(() => {});
      if (jobId === translationJob) setStatus('일기는 저장했어요. 자동 번역이 응답하지 않아 건너뛰었어요.');
      return;
    }
    if (!translator) {
      if (jobId === translationJob) setStatus('일기는 저장했어요. 자동 번역을 사용할 수 없어요.');
      return;
    }
    const translated = (await withTimeout(translator.translate(body), translationTimeoutMs)).trim();
    if (!translated || owner !== user?.id) return;
    const current = entries.find(entry => entry.id === saved.id);
    if (!current || current.body !== body || current.translation) return;
    const withTranslation = await saveEntry({ translation: translated }, current, owner);
    if (!withTranslation) return;
    if (activeId === saved.id && get('body').value.trim() === body && !get('translation').value.trim()) {
      get('translation').value = withTranslation.translation ?? translated;
    }
    if (jobId === translationJob) setStatus('일기와 일본어 번역을 저장했어요.');
  } catch (error) {
    console.error(error);
    if (jobId === translationJob) setStatus('일기는 저장했어요. 자동 번역을 완료하지 못했어요.');
  } finally {
    translator?.destroy?.();
  }
}

editor.onsubmit = event => {
  event.preventDefault();
  const body = get('body').value.trim();
  if (!body) {
    setStatus('일기 내용을 써 주세요.', true);
    get('body').focus();
    return;
  }
  const existing = entries.find(entry => entry.id === activeId);
  const written = get('translation').value.trim();
  const translation = existing?.body !== body && written === (existing?.translation ?? '') ? '' : written;
  // Start language-pack setup synchronously during the save gesture so Chrome can authorize its download.
  const setup = !translation && globalThis.Translator ? startTranslatorSetup() : null;
  const jobId = ++translationJob;

  void run(async () => {
    const owner = user?.id;
    const fields = { date: get('date').value || today(), title: get('title').value.trim(), body, translation };
    const stickers = stickerEditor.read();
    if (!cloud) fields.stickers = stickers;
    const inputs = editor.querySelectorAll('input, textarea');
    let saved;
    for (const input of inputs) input.readOnly = true;
    try {
      saved = await saveEntry(fields, existing, owner);
    } finally {
      for (const input of inputs) input.readOnly = false;
    }
    if (!saved) {
      if (setup) void setup.then(unused => unused?.destroy?.()).catch(() => {});
      return;
    }
    if (cloud) {
      try {
        localStorage.setItem(stickerKey(saved.id), JSON.stringify(stickers));
      } catch (error) {
        console.error(error);
      }
    }
    setEditor(saved);
    if (!setup) {
      setStatus(!translation && !globalThis.Translator
        ? '일기를 저장했어요. (이 브라우저는 자동 번역을 지원하지 않아요.)'
        : '일기를 저장했어요.');
      return;
    }
    setStatus('일기를 저장했어요. 일본어 번역을 준비하는 중이에요.');
    void runBackgroundTranslation(setup, saved, body, owner, jobId);
  }, '저장하지 못했어요. 다시 시도해 주세요.');
};

get('cancel').onclick = () => setEditor();
get('remove').onclick = () => {
  if (!activeId || !confirm('이 일기를 삭제할까요?')) return;
  translationJob += 1;
  void run(async () => {
    const id = activeId;
    const owner = user?.id;
    if (cloud) check(await cloud.from('diary_entries').delete().eq('id', id).eq('user_id', owner));
    if (owner !== user?.id) return;
    const updated = entries.filter(entry => entry.id !== id);
    if (cloud) {
      try {
        localStorage.removeItem(stickerKey(id));
      } catch (error) {
        console.error(error);
      }
    } else {
      writeLocalEntries(updated);
    }
    entries = updated;
    render();
    setEditor();
    setStatus('일기를 삭제했어요.');
  }, '삭제하지 못했어요. 다시 시도해 주세요.');
};

get('login').onsubmit = event => {
  event.preventDefault();
  void run(async () => {
    check(await cloud.auth.signInWithOtp({
      email: get('email').value.trim(),
      options: { emailRedirectTo: new URL('./', location.href).href, shouldCreateUser: false }
    }));
    setStatus('이메일로 받은 링크를 열어 주세요.');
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
      setTimeout(() => showSession(session).catch(error => {
        console.error(error);
        setStatus(error?.userMessage || '일기를 불러오지 못했어요. 페이지를 다시 열어 주세요.', true);
      }), 0);
    });
  } else {
    get('mode').hidden = false;
    await showSession();
  }
} catch (error) {
  console.error(error);
  setStatus(error?.userMessage || '일기장을 열지 못했어요. 페이지를 다시 열어 주세요.', true);
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    // The online diary remains available when offline installation is unavailable.
  });
}
