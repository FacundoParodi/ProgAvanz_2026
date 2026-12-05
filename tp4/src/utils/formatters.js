/**
 * Utilidades puras para formatear y sanitizar la metadata de lanzamientos
 * de Launch Library 2 (SpaceX), manejando campos nulos o vacíos de forma defensiva.
 */

/**
 * Formatea la fecha y hora de despegue (`net`) usando la zona horaria local del navegador.
 * @param {string | null | undefined} isoDate
 * @returns {string}
 */
export function formatLaunchDate(isoDate) {
  if (!isoDate) {
    return 'Fecha y hora no disponibles';
  }

  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return 'Fecha y hora no disponibles';
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'long',
    timeStyle: 'short',
  }).format(parsed);
}

/**
 * Clasifica el estado del lanzamiento para mostrar una etiqueta clara en Home y Detail.
 * @param {object} launch
 * @returns {{ kind: 'success' | 'failure' | 'upcoming' | 'unknown', label: string }}
 */
export function getLaunchStatusInfo(launch) {
  const status = launch?.status;
  const id = status?.id;
  const abbrev = (status?.abbrev || '').toLowerCase();
  const name = (status?.name || '').toLowerCase();

  if (id === 3 || abbrev === 'success' || name.includes('successful')) {
    return { kind: 'success', label: 'Exitoso' };
  }

  if (id === 4 || id === 7 || abbrev.includes('failure') || name.includes('failure')) {
    return { kind: 'failure', label: id === 7 ? 'Falla parcial' : 'Fallido' };
  }

  if (
    id === 1 ||
    id === 2 ||
    id === 5 ||
    id === 6 ||
    id === 8 ||
    abbrev === 'go' ||
    abbrev === 'tbd' ||
    abbrev === 'tbc' ||
    abbrev === 'hold' ||
    abbrev === 'in flight'
  ) {
    return { kind: 'upcoming', label: `Próximo (${status?.abbrev || 'Pendiente'})` };
  }

  return { kind: 'unknown', label: status?.name || 'Estado desconocido' };
}

/**
 * Obtiene el texto de fallas si las hubo; si no hubo, devuelve un mensaje claro.
 * @param {object} launch
 * @returns {{ hasFailure: boolean, text: string }}
 */
export function formatFailures(launch) {
  const failReason = typeof launch?.failreason === 'string' ? launch.failreason.trim() : '';
  if (failReason) {
    return { hasFailure: true, text: failReason };
  }

  const statusInfo = getLaunchStatusInfo(launch);
  if (statusInfo.kind === 'failure') {
    const statusDesc = launch?.status?.description?.trim();
    return {
      hasFailure: true,
      text: statusDesc || 'Lanzamiento fallido sin descripción técnica adicional.',
    };
  }

  return { hasFailure: false, text: 'Sin fallas registradas' };
}

/**
 * Obtiene la descripción de la misión o un texto por defecto si viene vacía/nula.
 * @param {object} launch
 * @returns {string}
 */
export function formatDetails(launch) {
  const description = launch?.mission?.description;
  if (typeof description === 'string' && description.trim().length > 0) {
    return description.trim();
  }
  return 'Sin descripción disponible para este lanzamiento';
}

/**
 * Obtiene el número de vuelo secuencial de SpaceX (`agency_launch_attempt_count`).
 * @param {object} launch
 * @returns {string}
 */
export function formatFlightNumber(launch) {
  const flightNum = launch?.agency_launch_attempt_count ?? launch?.orbital_launch_attempt_count;
  if (typeof flightNum === 'number' && Number.isFinite(flightNum)) {
    return `#${flightNum}`;
  }
  return 'No disponible';
}

/**
 * Devuelve la mejor URL de imagen pequeña para la card de Home.
 * @param {object} launch
 * @returns {string | null}
 */
export function getCardImageUrl(launch) {
  return launch?.image?.thumbnail_url || launch?.image?.image_url || null;
}

/**
 * Devuelve la mejor URL de imagen de la nave en alta resolución para Detail.
 * @param {object} launch
 * @returns {string | null}
 */
export function getDetailImageUrl(launch) {
  return launch?.image?.image_url || launch?.image?.thumbnail_url || null;
}

/**
 * Crea un elemento visual de reemplazo (placeholder) cuando falta una imagen o falla su carga.
 * @param {string} label
 * @returns {HTMLDivElement}
 */
export function createImagePlaceholder(label = 'Sin imagen disponible') {
  const placeholder = document.createElement('div');
  placeholder.className = 'image-placeholder';
  placeholder.setAttribute('role', 'img');
  placeholder.setAttribute('aria-label', label);

  const icon = document.createElement('span');
  icon.className = 'image-placeholder-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = '🚀';

  const text = document.createElement('span');
  text.className = 'image-placeholder-text';
  text.textContent = label;

  placeholder.append(icon, text);
  return placeholder;
}
