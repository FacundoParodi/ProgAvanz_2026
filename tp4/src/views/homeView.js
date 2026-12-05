import { fetchLaunchesPage } from '../services/spacexApi.js';
import {
  createImagePlaceholder,
  getCardImageUrl,
  getLaunchStatusInfo,
} from '../utils/formatters.js';

/**
 * Construye el estado visual de carga mientras se obtienen los lanzamientos.
 * @returns {HTMLElement}
 */
function createLoadingState() {
  const section = document.createElement('section');
  section.className = 'state-card';

  const spinner = document.createElement('div');
  spinner.className = 'spinner';
  spinner.setAttribute('aria-hidden', 'true');

  const text = document.createElement('p');
  text.textContent = 'Cargando lanzamientos de SpaceX...';

  section.append(spinner, text);
  return section;
}

/**
 * Construye el estado de error con botón de reintento (sin datos locales de respaldo).
 * @param {string} errorMessage
 * @param {() => void} onRetry
 * @returns {HTMLElement}
 */
function createErrorState(errorMessage, onRetry) {
  const section = document.createElement('section');
  section.className = 'state-card state-card-error';

  const title = document.createElement('h1');
  title.textContent = 'No se pudieron cargar los lanzamientos';

  const detail = document.createElement('p');
  detail.textContent = errorMessage || 'Ocurrió un error al consultar la API.';

  const retryBtn = document.createElement('button');
  retryBtn.type = 'button';
  retryBtn.className = 'btn btn-primary';
  retryBtn.textContent = 'Reintentar';
  retryBtn.addEventListener('click', onRetry);

  section.append(title, detail, retryBtn);
  return section;
}

/**
 * Crea una card individual de lanzamiento para la grilla de Home.
 * La imagen es clickeable y navega hacia la ruta de detalle `#/launch/<id>`.
 * @param {object} launch
 * @returns {HTMLElement}
 */
function createLaunchCard(launch) {
  const article = document.createElement('article');
  article.className = 'launch-card';

  const detailHref = `#/launch/${encodeURIComponent(launch.id)}`;
  const launchName = launch?.name || 'Lanzamiento sin nombre';

  const imageLink = document.createElement('a');
  imageLink.href = detailHref;
  imageLink.className = 'card-image-link';
  imageLink.setAttribute('aria-label', `Ver detalle del lanzamiento ${launchName}`);

  const imageUrl = getCardImageUrl(launch);
  if (imageUrl) {
    const img = document.createElement('img');
    img.src = imageUrl;
    img.alt = `Imagen de ${launchName}`;
    img.loading = 'lazy';
    img.className = 'card-image';
    img.addEventListener('error', () => {
      img.replaceWith(createImagePlaceholder('Imagen no disponible'));
    });
    imageLink.append(img);
  } else {
    imageLink.append(createImagePlaceholder('Sin imagen'));
  }

  const body = document.createElement('div');
  body.className = 'card-body';

  const statusInfo = getLaunchStatusInfo(launch);
  const badge = document.createElement('span');
  badge.className = `status-badge status-${statusInfo.kind}`;
  badge.textContent = statusInfo.label;

  const title = document.createElement('h2');
  title.className = 'card-title';
  title.textContent = launchName;

  body.append(badge, title);
  article.append(imageLink, body);
  return article;
}

/**
 * Calcula los números de página a mostrar en la barra de paginación clásica.
 * @param {number} currentPage
 * @param {number} totalPages
 * @returns {Array<number | '...'>}
 */
function getPaginationItems(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) {
    pages.push('...');
  }

  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }

  if (end < totalPages - 1) {
    pages.push('...');
  }

  pages.push(totalPages);
  return pages;
}

/**
 * Crea la barra de paginación clásica (Anterior / páginas / Siguiente).
 * @param {number} currentPage
 * @param {number} totalPages
 * @returns {HTMLElement}
 */
function createPaginationNav(currentPage, totalPages) {
  const nav = document.createElement('nav');
  nav.className = 'pagination';
  nav.setAttribute('aria-label', 'Paginación de lanzamientos');

  const pageHref = (pageNum) => (pageNum <= 1 ? '#/' : `#/page/${pageNum}`);

  const prevEl = document.createElement(currentPage > 1 ? 'a' : 'span');
  prevEl.className = `page-btn${currentPage <= 1 ? ' page-btn-disabled' : ''}`;
  prevEl.textContent = '← Anterior';
  if (currentPage > 1) {
    prevEl.href = pageHref(currentPage - 1);
  } else {
    prevEl.setAttribute('aria-disabled', 'true');
  }
  nav.append(prevEl);

  const items = getPaginationItems(currentPage, totalPages);
  for (const item of items) {
    if (item === '...') {
      const dots = document.createElement('span');
      dots.className = 'page-ellipsis';
      dots.textContent = '…';
      dots.setAttribute('aria-hidden', 'true');
      nav.append(dots);
      continue;
    }

    const link = document.createElement('a');
    link.href = pageHref(item);
    link.className = `page-btn${item === currentPage ? ' page-btn-active' : ''}`;
    link.textContent = String(item);
    if (item === currentPage) {
      link.setAttribute('aria-current', 'page');
    }
    nav.append(link);
  }

  const nextEl = document.createElement(currentPage < totalPages ? 'a' : 'span');
  nextEl.className = `page-btn${currentPage >= totalPages ? ' page-btn-disabled' : ''}`;
  nextEl.textContent = 'Siguiente →';
  if (currentPage < totalPages) {
    nextEl.href = pageHref(currentPage + 1);
  } else {
    nextEl.setAttribute('aria-disabled', 'true');
  }
  nav.append(nextEl);

  return nav;
}

/**
 * Renderiza la vista principal (Home) con la grilla de cards y paginación clásica.
 * @param {HTMLElement} container
 * @param {{ page: number, isStale: () => boolean }} options
 */
export async function renderHomeView(container, { page, isStale }) {
  container.replaceChildren(createLoadingState());

  try {
    const data = await fetchLaunchesPage(page);
    if (isStale()) return;

    if (page > data.totalPages) {
      window.location.hash = data.totalPages > 1 ? `#/page/${data.totalPages}` : '#/';
      return;
    }

    const wrapper = document.createElement('section');
    wrapper.className = 'home-view';

    const header = document.createElement('div');
    header.className = 'home-header';

    const headingGroup = document.createElement('div');
    const h1 = document.createElement('h1');
    h1.textContent = 'Lanzamientos de SpaceX';

    const subtitle = document.createElement('p');
    subtitle.className = 'home-subtitle';
    subtitle.textContent =
      'Hacé clic en la imagen de cualquier lanzamiento para ver sus detalles técnicos.';

    headingGroup.append(h1, subtitle);

    const meta = document.createElement('p');
    meta.className = 'home-meta';
    meta.textContent = `Página ${data.page} de ${data.totalPages} · ${data.count} lanzamientos`;

    header.append(headingGroup, meta);

    const grid = document.createElement('div');
    grid.className = 'launches-grid';

    if (data.results.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'empty-message';
      empty.textContent = 'No se encontraron lanzamientos para mostrar en esta página.';
      wrapper.append(header, empty);
    } else {
      for (const launch of data.results) {
        grid.append(createLaunchCard(launch));
      }
      wrapper.append(header, grid, createPaginationNav(data.page, data.totalPages));
    }

    container.replaceChildren(wrapper);
  } catch (error) {
    if (isStale()) return;
    container.replaceChildren(
      createErrorState(error.message, () => {
        renderHomeView(container, { page, isStale });
      })
    );
  }
}
