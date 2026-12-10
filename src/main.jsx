import { render } from 'preact';
import { App } from './app.jsx';
import './styles.css';

render(<App />, document.getElementById('app'));

// Pide al navegador que no borre los datos por falta de espacio.
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
