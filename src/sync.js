// Sincronización opcional con Supabase (tu propio proyecto gratuito).
// La URL y la clave se guardan solo en este dispositivo, nunca en el repositorio.
import * as S from './store.js';

const CFG_KEY = 'tareas.sync';
let sb = null;
let user = null;
let channel = null;
let status = 'local'; // local | signedout | syncing | ok | offline | error
let lastError = '';
let started = false;
let afterPull = null;
const listeners = new Set();

export const onStatus = (f) => (listeners.add(f), () => listeners.delete(f));
const setStatus = (s, err = '') => {
  status = s;
  lastError = err;
  listeners.forEach((f) => f());
};
export const getStatus = () => ({ status, email: user?.email || '', error: lastError, configured: !!cfg() });
export const setAfterPull = (f) => (afterPull = f);
export const cfg = () => {
  try {
    return JSON.parse(localStorage.getItem(CFG_KEY) || 'null');
  } catch {
    return null;
  }
};

async function client() {
  const c = cfg();
  if (!c) return null;
  if (!sb) {
    const { createClient } = await import('@supabase/supabase-js');
    sb = createClient(c.url, c.key, { auth: { persistSession: true, storageKey: 'tareas.auth', autoRefreshToken: true } });
  }
  return sb;
}

export async function init() {
  const c = await client();
  if (!c) return setStatus('local');
  const { data } = await c.auth.getSession();
  user = data.session?.user || null;
  if (!user) return setStatus('signedout');
  start();
}

export async function configure(url, key) {
  localStorage.setItem(CFG_KEY, JSON.stringify({ url: url.trim().replace(/\/$/, ''), key: key.trim() }));
  sb = null;
  await init();
}

export async function signIn(email, password) {
  const c = await client();
  if (!c) throw new Error('Configura primero la URL y la clave');
  const { data, error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw error;
  user = data.user;
  S.markAllDirty();
  S.setMeta('lastPull', null);
  start();
}

export async function signOut() {
  if (sb) await sb.auth.signOut();
  user = null;
  if (channel) sb.removeChannel(channel);
  channel = null;
  setStatus('signedout');
}

export function forget() {
  localStorage.removeItem(CFG_KEY);
  sb = null;
  user = null;
  setStatus('local');
}

let debounce = null;
function start() {
  setStatus('syncing');
  subscribeRealtime();
  syncNow();
  if (started) return;
  started = true;
  S.setChangeHook(() => {
    clearTimeout(debounce);
    debounce = setTimeout(syncNow, 1200);
  });
  window.addEventListener('online', syncNow);
  document.addEventListener('visibilitychange', () => !document.hidden && syncNow());
  setInterval(syncNow, 60000);
}

function subscribeRealtime() {
  if (!sb || !user) return;
  if (channel) sb.removeChannel(channel);
  channel = sb
    .channel('items-' + user.id)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'items', filter: `user_id=eq.${user.id}` }, (p) => {
      if (p.new && p.new.id) S.mergeRemote([p.new]);
    })
    .subscribe();
}

let running = false;
let again = false;
export async function syncNow() {
  if (!sb || !user) return;
  if (running) {
    again = true;
    return;
  }
  running = true;
  try {
    await pull();
    await push();
    setStatus('ok');
  } catch (e) {
    console.warn('sync', e);
    setStatus(navigator.onLine ? 'error' : 'offline', e.message || String(e));
  } finally {
    running = false;
    if (again) {
      again = false;
      syncNow();
    }
  }
}

async function pull() {
  let since = S.getMeta('lastPull');
  let changed = false;
  for (let page = 0; page < 50; page++) {
    let q = sb.from('items').select('id,data,updated_at,deleted,server_ts').order('server_ts', { ascending: true }).limit(1000);
    if (since) q = q.gt('server_ts', since);
    const { data, error } = await q;
    if (error) throw error;
    if (!data.length) break;
    if (S.mergeRemote(data)) changed = true;
    since = data[data.length - 1].server_ts;
    S.setMeta('lastPull', since);
    if (data.length < 1000) break;
  }
  if (changed && afterPull) afterPull();
}

async function push() {
  const dirty = S.dirtyItems();
  for (let i = 0; i < dirty.length; i += 500) {
    const chunk = dirty.slice(i, i + 500);
    const rows = chunk.map((it) => ({ user_id: user.id, id: it.id, data: it, updated_at: it.updatedAt, deleted: !!it.deleted }));
    const { error } = await sb.from('items').upsert(rows, { onConflict: 'user_id,id' });
    if (error) throw error;
    S.clearDirty(chunk);
  }
}
