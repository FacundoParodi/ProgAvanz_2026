import './styles/main.css';
import { initRouter } from './router/router.js';

const appContainer = document.getElementById('app');

if (!appContainer) {
  throw new Error('No se encontró el contenedor principal #app en index.html.');
}

initRouter(appContainer);
