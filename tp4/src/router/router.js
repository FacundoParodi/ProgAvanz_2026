import { renderHomeView } from '../views/homeView.js';
import { renderDetailView } from '../views/detailView.js';

/**
 * Router del lado del cliente basado en Hash Routing (#/...).
 * Permite recargar rutas directamente y funciona en cualquier servidor estático sin configuración extra.
 */

let lastHomePage = 1;
let currentRenderToken = 0;

/**
 * Parsea el hash actual y determina la ruta y parámetros correspondientes.
 * @param {string} rawHash
 * @returns {{ name: 'home', page: number } | { name: 'detail', id: string } | { name: 'not-found', path: string }}
 */
function parseHash(rawHash) {
  const cleaned = (rawHash || '').replace(/^#/, '') || '/';
  const normalized = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;

  if (normalized === '/' || normalized === '/home') {
    return { name: 'home', page: 1 };
  }

  const pageMatch = normalized.match(/^\/page\/(\d+)\/?$/);
  if (pageMatch) {
    const parsedPage = Number.parseInt(pageMatch[1], 10);
    return { name: 'home', page: parsedPage > 0 ? parsedPage : 1 };
  }

  const detailMatch = normalized.match(/^\/launch\/([^/]+)\/?$/);
  if (detailMatch) {
    return { name: 'detail', id: decodeURIComponent(detailMatch[1]) };
  }

  return { name: 'not-found', path: normalized };
}

/**
 * Renderiza una vista 404 interna cuando el usuario ingresa una ruta inexistente.
 * @param {HTMLElement} container
 * @param {string} path
 */
function renderNotFoundView(container, path) {
  container.replaceChildren();

  const section = document.createElement('section');
  section.className = 'state-card';

  const title = document.createElement('h1');
  title.textContent = 'Ruta no encontrada';

  const message = document.createElement('p');
  message.textContent = `No existe una vista para la ruta "${path}".`;

  const backLink = document.createElement('a');
  backLink.href = '#/';
  backLink.className = 'btn btn-primary';
  backLink.textContent = 'Volver al inicio';

  section.append(title, message, backLink);
  container.append(section);
}

/**
 * Inicializa el router y lo vincula al contenedor principal de la SPA.
 * @param {HTMLElement} appContainer
 */
export function initRouter(appContainer) {
  const handleRouteChange = async () => {
    const token = ++currentRenderToken;
    const isStale = () => token !== currentRenderToken;
    const route = parseHash(window.location.hash);

    window.scrollTo({ top: 0, behavior: 'instant' });

    if (route.name === 'home') {
      lastHomePage = route.page;
      await renderHomeView(appContainer, {
        page: route.page,
        isStale,
      });
      return;
    }

    if (route.name === 'detail') {
      await renderDetailView(appContainer, {
        id: route.id,
        backHash: lastHomePage > 1 ? `#/page/${lastHomePage}` : '#/',
        isStale,
      });
      return;
    }

    renderNotFoundView(appContainer, route.path);
  };

  window.addEventListener('hashchange', handleRouteChange);
  handleRouteChange();
}
