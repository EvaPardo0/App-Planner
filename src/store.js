// Almacén local (localStorage) con marcas de tiempo por elemento para sincronizar.
// Todo es un "item" {id, type, ..., updatedAt, deleted?}.
// Tipos: task, project, milestone, person, template, day, settings.

const KEY = 'tareas.v1';
export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

let items = {};
let meta = { dirty: {}, lastPull: null };
const listeners = new Set();
let version = 0;
let batching = 0;
let pendingEmit = false;
let pendingLocal = false;
let changeHook = null;
let tx = null; // transacción activa (para deshacer)

export const DEFAULT_SETTINGS = {
  id: 'settings',
  type: 'settings',
  hoursPerDay: 8,
  buffer: 0.25,
  workdays: [1, 2, 3, 4, 5],
  followUpDays: 3,
  updatedAt: 1,
};

import { SEED_TEMPLATES } from './templates.js';

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const o = JSON.parse(raw);
      items = o.items || {};
      meta = { dirty: {}, lastPull: null, ...(o.meta || {}) };
    }
  } catch (e) {
    console.error('No se pudo leer el almacenamiento local', e);
  }
  if (!items.settings) items.settings = { ...DEFAULT_SETTINGS };
  for (const t of SEED_TEMPLATES) if (!items[t.id]) items[t.id] = { ...t, updatedAt: 1 };
}
load();

let saveTimer = null;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 250);
}
export function saveNow() {
  clearTimeout(saveTimer);
  try {
    localStorage.setItem(KEY, JSON.stringify({ items, meta }));
  } catch (e) {
    console.error('No se pudo guardar', e);
  }
}
window.addEventListener('beforeunload', saveNow);
// Otra pestaña guardó cambios: fusiona lo más reciente para no pisarnos.
window.addEventListener('storage', (e) => {
  if (e.key !== KEY || !e.newValue) return;
  try {
    const o = JSON.parse(e.newValue);
    let changed = false;
    for (const id in o.items || {}) {
      const r = o.items[id];
      if (!items[id] || (r.updatedAt || 0) > (items[id].updatedAt || 0)) {
        items[id] = r;
        changed = true;
      }
    }
    Object.assign(meta.dirty, (o.meta && o.meta.dirty) || {});
    if (changed) emit(false);
  } catch {}
});
document.addEventListener('visibilitychange', () => document.hidden && saveNow());

function emit(local = true) {
  if (local) pendingLocal = true;
  if (batching) {
    pendingEmit = true;
    return;
  }
  version++;
  scheduleSave();
  const wasLocal = pendingLocal;
  pendingLocal = false;
  listeners.forEach((f) => f());
  if (wasLocal && changeHook) changeHook();
}

export const subscribe = (f) => {
  listeners.add(f);
  return () => listeners.delete(f);
};
export const getVersion = () => version;
export const setChangeHook = (f) => (changeHook = f);
export const getMeta = (k) => meta[k];
export const setMeta = (k, v) => {
  meta[k] = v;
  scheduleSave();
};

export function batch(fn) {
  batching++;
  try {
    return fn();
  } finally {
    batching--;
    if (!batching && pendingEmit) {
      pendingEmit = false;
      emit(pendingLocal);
    }
  }
}

export const get = (id) => {
  const x = id && items[id];
  return x && !x.deleted ? x : null;
};
export const all = (type) => {
  const out = [];
  for (const k in items) {
    const x = items[k];
    if (x.type === type && !x.deleted) out.push(x);
  }
  return out;
};
export const settings = () => ({ ...DEFAULT_SETTINGS, ...(items.settings || {}) });

function touch(id) {
  if (tx && !(id in tx.prev)) tx.prev[id] = items[id] ? JSON.parse(JSON.stringify(items[id])) : null;
}

/** Fusiona campos sobre el item existente (o lo crea). */
export function put(obj) {
  touch(obj.id);
  const prev = items[obj.id];
  const it = { ...prev, ...obj, updatedAt: Math.max(Date.now(), (prev?.updatedAt || 0) + 1) };
  items[obj.id] = it;
  meta.dirty[obj.id] = 1;
  emit();
  return it;
}
/** Sustituye el item completo. */
export function replace(obj) {
  touch(obj.id);
  const prev = items[obj.id];
  items[obj.id] = { ...obj, updatedAt: Math.max(Date.now(), (prev?.updatedAt || 0) + 1) };
  meta.dirty[obj.id] = 1;
  emit();
}
export function create(type, data) {
  return put({ id: uid(), type, createdAt: Date.now(), ...data });
}
export function remove(id) {
  if (items[id] && !items[id].deleted) put({ id, deleted: true });
}

/** Ejecuta fn registrando el estado previo; devuelve una función para deshacer. */
export function transaction(fn) {
  const outer = tx;
  const mine = outer || { prev: {} };
  tx = mine;
  let result;
  try {
    result = batch(fn);
  } finally {
    tx = outer;
  }
  const snapshot = mine.prev;
  const undo = () =>
    batch(() => {
      for (const id in snapshot) {
        const p = snapshot[id];
        if (p === null) remove(id);
        else replace(p);
      }
    });
  return { result, undo };
}

// ---------- Sincronización ----------
export function dirtyItems() {
  return Object.keys(meta.dirty)
    .map((id) => items[id])
    .filter(Boolean);
}
export function clearDirty(pushed) {
  for (const it of pushed) {
    const cur = items[it.id];
    if (cur && cur.updatedAt === it.updatedAt) delete meta.dirty[it.id];
  }
  scheduleSave();
}
export function markAllDirty() {
  for (const id in items) if (items[id].updatedAt > 1) meta.dirty[id] = 1;
  scheduleSave();
}
/** rows: [{id, data, updated_at, deleted}] */
export function mergeRemote(rows) {
  let changed = false;
  for (const r of rows) {
    const local = items[r.id];
    const remote = { ...(r.data || {}), id: r.id, updatedAt: Number(r.updated_at), deleted: !!r.deleted };
    if (!local || remote.updatedAt > local.updatedAt) {
      items[r.id] = remote;
      delete meta.dirty[r.id];
      changed = true;
    }
  }
  if (changed) emit(false);
  return changed;
}

// ---------- Copia de seguridad ----------
export function downloadBackup() {
  const blob = new Blob([exportJSON()], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  const d = new Date();
  const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  a.download = `planner-copia-${ds}.json`;
  a.click();
  setMeta('lastExport', ds);
}
export function exportJSON() {
  return JSON.stringify({ app: 'tareas', version: 1, exportedAt: new Date().toISOString(), items }, null, 1);
}
export function importJSON(text) {
  const o = JSON.parse(text);
  if (!o.items) throw new Error('Archivo no válido');
  batch(() => {
    for (const id in o.items) {
      const it = o.items[id];
      const cur = items[id];
      if (!cur || (it.updatedAt || 0) >= (cur.updatedAt || 0)) {
        items[id] = { ...it, updatedAt: Math.max(Date.now(), it.updatedAt || 0) };
        meta.dirty[id] = 1;
      }
    }
    emit();
  });
}
export function wipeLocal() {
  items = {};
  meta = { dirty: {}, lastPull: null };
  load();
  saveNow();
  emit(false);
}
