import { supabaseUrl, supabasePublishableKey } from './config.js';

const get = id => document.getElementById(id);
const editor = get('editor');
const status = get('status');
const storageKey = 'watashi-no-nikki:entries:v1';
let cloud, user, entries = [], activeId = null, busy = false;

function today() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map(value => String(value).padStart(2, '0')).join('-');
}

function setEditor(entry) {
  activeId = entry?.id ?? null;
  get('date').value = entry?.date ?? today();
  get('title').value = entry?.title ?? '';
  get('body').value = entry?.body ?? '';
  get('editor-heading').textContent = entry ? '日記を編集' : '日記を書く';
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
    button.append(date, entry.title || '無題');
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
  for (const element of document.querySelectorAll('button')) element.disabled = true;
  status.textContent = '';
  try {
    await action();
  } catch {
    status.textContent = errorMessage;
  } finally {
    busy = false;
    for (const element of document.querySelectorAll('button')) element.disabled = false;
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
    ? check(await cloud.from('diary_entries').select('id,date,title,body,created_at').eq('user_id', owner))
    : JSON.parse(localStorage.getItem(storageKey) ?? '[]');
  if (owner !== user?.id) return;
  entries = loaded;
  render();
  get('workspace').hidden = false;
}

editor.onsubmit = event => {
  event.preventDefault();
  const body = get('body').value.trim();
  if (!body) {
    status.textContent = '本文を書いてください。';
    get('body').focus();
    return;
  }
  void run(async () => {
    const fields = { date: get('date').value, title: get('title').value.trim(), body };
    const existing = entries.find(entry => entry.id === activeId);
    const owner = user?.id;
    let saved;
    if (cloud) {
      const query = existing
        ? cloud.from('diary_entries').update(fields).eq('id', existing.id).eq('user_id', owner)
        : cloud.from('diary_entries').insert({ ...fields, user_id: owner });
      saved = check(await query.select('id,date,title,body,created_at').single());
    } else {
      saved = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...existing, ...fields };
    }
    if (owner !== user?.id) return;
    const updated = [...entries.filter(entry => entry.id !== saved.id), saved];
    if (!cloud) localStorage.setItem(storageKey, JSON.stringify(updated));
    entries = updated;
    render();
    setEditor();
    status.textContent = '日記を保存しました。';
  }, '保存できませんでした。もう一度お試しください。');
};

get('cancel').onclick = () => setEditor();
get('remove').onclick = () => {
  if (!activeId || !confirm('この日記を削除しますか？')) return;
  void run(async () => {
    const id = activeId;
    const owner = user?.id;
    if (cloud) check(await cloud.from('diary_entries').delete().eq('id', id).eq('user_id', owner));
    if (owner !== user?.id) return;
    const updated = entries.filter(entry => entry.id !== id);
    if (!cloud) localStorage.setItem(storageKey, JSON.stringify(updated));
    entries = updated;
    render();
    setEditor();
    status.textContent = '日記を削除しました。';
  }, '削除できませんでした。もう一度お試しください。');
};

get('login').onsubmit = event => {
  event.preventDefault();
  void run(async () => {
    check(await cloud.auth.signInWithOtp({
      email: get('email').value.trim(),
      options: { emailRedirectTo: new URL('./', location.href).href, shouldCreateUser: false }
    }));
    status.textContent = 'メールに届いたリンクを開いてください。';
  }, 'メールを送れませんでした。登録済みのメールアドレスを確認してください。');
};

get('logout').onclick = () => void run(async () => {
  check(await cloud.auth.signOut());
}, 'ログアウトできませんでした。');

try {
  if (supabaseUrl && supabasePublishableKey) {
    const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2.49.4');
    cloud = createClient(supabaseUrl, supabasePublishableKey);
    cloud.auth.onAuthStateChange((event, session) => {
      if (!['INITIAL_SESSION', 'SIGNED_IN', 'SIGNED_OUT'].includes(event)) return;
      if (event !== 'INITIAL_SESSION' && user?.id === session?.user?.id) return;
      setTimeout(() => showSession(session).catch(() => {
        status.textContent = '日記を読み込めませんでした。ページを開き直してください。';
      }), 0);
    });
  } else {
    get('mode').hidden = false;
    await showSession();
  }
} catch {
  status.textContent = '日記帳を開けませんでした。ページを開き直してください。';
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    // The online diary remains available when offline installation is unavailable.
  });
}
