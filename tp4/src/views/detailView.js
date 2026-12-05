import { fetchLaunchById } from '../services/spacexApi.js';
import {
  createImagePlaceholder,
  formatDetails,
  formatFailures,
  formatFlightNumber,
  formatLaunchDate,
  getDetailImageUrl,
  getLaunchStatusInfo,
} from '../utils/formatters.js';

/**
 * Crea un ítem de definición (etiqueta + valor) para la ficha de detalle.
 * @param {string} label
 * @param {string} value
 * @param {string} [extraClass]
 * @returns {HTMLDivElement}
 */
function createDetailField(label, value, extraClass = '') {
  const row = document.createElement('div');
  row.className = `detail-field${extraClass ? ` ${extraClass}` : ''}`;

  const dt = document.createElement('dt');
  dt.textContent = label;

  const dd = document.createElement('dd');
  dd.textContent = value;

  row.append(dt, dd);
  return row;
}

/**
 * Renderiza la vista de detalle para un lanzamiento específico.
 * Muestra: imagen de la nave, fallas si las hubo, campo de detalle,
 * número de vuelo y fecha/hora de despegue en hora local del navegador.
 *
 * @param {HTMLElement} container
 * @param {{ id: string, backHash: string, isStale: () => boolean }} options
 */
export async function renderDetailView(container, { id, backHash, isStale }) {
  const loading = document.createElement('section');
  loading.className = 'state-card';

  const spinner = document.createElement('div');
  spinner.className = 'spinner';
  spinner.setAttribute('aria-hidden', 'true');

  const loadingText = document.createElement('p');
  loadingText.textContent = 'Cargando detalle del lanzamiento...';

  loading.append(spinner, loadingText);
  container.replaceChildren(loading);

  try {
    const launch = await fetchLaunchById(id);
    if (isStale()) return;

    if (!launch) {
      const notFound = document.createElement('section');
      notFound.className = 'state-card';

      const title = document.createElement('h1');
      title.textContent = 'Lanzamiento no encontrado';

      const msg = document.createElement('p');
      msg.textContent = `No se encontró ningún lanzamiento con el identificador "${id}".`;

      const backLink = document.createElement('a');
      backLink.href = backHash;
      backLink.className = 'btn btn-primary';
      backLink.textContent = '← Volver al listado';

      notFound.append(title, msg, backLink);
      container.replaceChildren(notFound);
      return;
    }

    const section = document.createElement('section');
    section.className = 'detail-view';

    const topBar = document.createElement('div');
    topBar.className = 'detail-topbar';

    const backLink = document.createElement('a');
    backLink.href = backHash;
    backLink.className = 'btn btn-secondary';
    backLink.textContent = '← Volver al listado';
    topBar.append(backLink);

    const card = document.createElement('article');
    card.className = 'detail-card';

    // Columna de imagen de la nave
    const mediaBox = document.createElement('div');
    mediaBox.className = 'detail-media';

    const launchName = launch?.name || 'Lanzamiento sin nombre';
    const imageUrl = getDetailImageUrl(launch);
    if (imageUrl) {
      const img = document.createElement('img');
      img.src = imageUrl;
      img.alt = `Imagen de la nave: ${launchName}`;
      img.className = 'detail-image';
      img.addEventListener('error', () => {
        img.replaceWith(createImagePlaceholder('Imagen de la nave no disponible'));
      });
      mediaBox.append(img);
    } else {
      mediaBox.append(createImagePlaceholder('Imagen de la nave no disponible'));
    }

    // Columna de información técnica
    const infoBox = document.createElement('div');
    infoBox.className = 'detail-info';

    const statusInfo = getLaunchStatusInfo(launch);
    const badge = document.createElement('span');
    badge.className = `status-badge status-${statusInfo.kind}`;
    badge.textContent = statusInfo.label;

    const title = document.createElement('h1');
    title.className = 'detail-title';
    title.textContent = launchName;

    const failureInfo = formatFailures(launch);

    const list = document.createElement('dl');
    list.className = 'detail-list';

    list.append(
      createDetailField('Número de vuelo', formatFlightNumber(launch)),
      createDetailField('Fecha y hora de despegue (hora local)', formatLaunchDate(launch.net)),
      createDetailField(
        'Fallas',
        failureInfo.text,
        failureInfo.hasFailure ? 'detail-field-failure' : ''
      ),
      createDetailField('Detalle de la misión', formatDetails(launch))
    );

    infoBox.append(badge, title, list);
    card.append(mediaBox, infoBox);
    section.append(topBar, card);

    container.replaceChildren(section);
  } catch (error) {
    if (isStale()) return;

    const errorCard = document.createElement('section');
    errorCard.className = 'state-card state-card-error';

    const title = document.createElement('h1');
    title.textContent = 'Error al cargar el lanzamiento';

    const detail = document.createElement('p');
    detail.textContent = error.message || 'Ocurrió un error al consultar la API.';

    const actions = document.createElement('div');
    actions.className = 'state-actions';

    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'btn btn-primary';
    retryBtn.textContent = 'Reintentar';
    retryBtn.addEventListener('click', () => {
      renderDetailView(container, { id, backHash, isStale });
    });

    const backLink = document.createElement('a');
    backLink.href = backHash;
    backLink.className = 'btn btn-secondary';
    backLink.textContent = '← Volver al listado';

    actions.append(retryBtn, backLink);
    errorCard.append(title, detail, actions);
    container.replaceChildren(errorCard);
  }
}
