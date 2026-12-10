// Estado de interfaz (no se sincroniza).
import { useEffect, useState } from 'preact/hooks';

const state = {
  view: localStorage.getItem('tareas.view') || 'today',
  projectId: null,
  personId: null,
  editId: null,
  selecting: false,
  selection: new Set(),
  moveIds: null,
  toast: null,
  modal: null, // {kind, ...}
  more: false,
};
const ls = new Set();
export const ui = state;
export function setUI(patch) {
  Object.assign(state, patch);
  if (patch.view) localStorage.setItem('tareas.view', patch.view);
  ls.forEach((f) => f());
}
export function useUI() {
  const [, f] = useState(0);
  useEffect(() => {
    const l = () => f((x) => x + 1);
    ls.add(l);
    return () => ls.delete(l);
  }, []);
  return state;
}
export function go(view, extra = {}) {
  setUI({ view, editId: null, more: false, ...extra });
  window.scrollTo(0, 0);
}
export function toggleSel(id) {
  const s = new Set(state.selection);
  s.has(id) ? s.delete(id) : s.add(id);
  setUI({ selection: s, selecting: s.size > 0 || state.selecting });
}
export function clearSel() {
  setUI({ selection: new Set(), selecting: false });
}
let toastTimer = null;
/** Muestra un aviso; si se pasa undo, ofrece "Deshacer". */
export function toast(text, undo) {
  clearTimeout(toastTimer);
  setUI({ toast: { text, undo, k: Math.random() } });
  toastTimer = setTimeout(() => setUI({ toast: null }), undo ? 6000 : 2500);
}
export const openModal = (m) => setUI({ modal: m });
export const closeModal = () => setUI({ modal: null });
