import { render } from 'preact';
import { App } from './app.jsx';
import './styles.css';
import { registerSW } from 'virtual:pwa-register';

// Actualización automática: busca versión nueva al abrir, al volver a la ventana y cada 15 min.
let reg = null;
export const checkForUpdate = () => reg && reg.update();
window.__checkForUpdate = checkForUpdate;
const updateSW = registerSW({
  immediate: true,
  onRegisteredSW(_url, r) {
    reg = r;
    if (!r) return;
    setInterval(() => r.update(), 15 * 60 * 1000);
    document.addEventListener('visibilitychange', () => !document.hidden && r.update());
  },
  onNeedRefresh() {
    updateSW(true);
  },
});

render(<App />, document.getElementById('app'));

// Pide al navegador que no borre los datos por falta de espacio.
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
