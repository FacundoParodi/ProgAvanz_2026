/**
 * Servicio de acceso a datos de lanzamientos de SpaceX.
 *
 * NOTA IMPORTANTE SOBRE EL ENDPOINT:
 * El enlace indicado originalmente en la consigna (https://api.spacexdata.com/v5/launches)
 * ya no se encuentra disponible (devuelve HTTP 522 por archivo/caída del servidor original).
 * En su lugar se utiliza la API pública activa Launch Library 2 (The Space Devs),
 * filtrada específicamente por SpaceX (lsp__id=121), que cumple exactamente la misma función,
 * es gratuita, no requiere API key y habilita CORS para consumo directo desde el navegador.
 */

export const API_BASE_URL = 'https://lldev.thespacedevs.com/2.3.0/launches/';
export const SPACEX_LSP_ID = 121;
export const PAGE_SIZE = 20;
const REQUEST_TIMEOUT_MS = 15000;

/** Caché en memoria durante la sesión para evitar descargas repetidas al navegar */
const pageCache = new Map();
const launchByIdCache = new Map();

/**
 * Ejecuta una petición GET con límite de tiempo (AbortController) y validación HTTP.
 * @param {string} url
 * @returns {Promise<any>}
 */
async function fetchJsonWithTimeout(url) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
      },
    });

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      throw new Error(`La API respondió con estado HTTP ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error('La solicitud excedió el tiempo máximo de espera. Intentá nuevamente.');
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Obtiene una página de lanzamientos de SpaceX usando la paginación nativa (limit/offset).
 * @param {number} page Número de página (base 1)
 * @returns {Promise<{ count: number, page: number, pageSize: number, totalPages: number, results: Array<object> }>}
 */
export async function fetchLaunchesPage(page = 1) {
  const safePage = Number.isInteger(page) && page > 0 ? page : 1;

  if (pageCache.has(safePage)) {
    return pageCache.get(safePage);
  }

  const offset = (safePage - 1) * PAGE_SIZE;
  const url = `${API_BASE_URL}?lsp__id=${SPACEX_LSP_ID}&limit=${PAGE_SIZE}&offset=${offset}`;
  const data = await fetchJsonWithTimeout(url);

  if (!data || !Array.isArray(data.results)) {
    throw new Error('La respuesta de la API no tiene el formato esperado.');
  }

  const count = typeof data.count === 'number' ? data.count : data.results.length;
  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  for (const launch of data.results) {
    if (launch && launch.id) {
      launchByIdCache.set(String(launch.id), launch);
    }
  }

  const pagePayload = {
    count,
    page: safePage,
    pageSize: PAGE_SIZE,
    totalPages,
    results: data.results,
  };

  pageCache.set(safePage, pagePayload);
  return pagePayload;
}

/**
 * Obtiene el detalle de un lanzamiento de SpaceX por su ID.
 * Reutiliza la caché en memoria si ya fue cargado desde Home; de lo contrario consulta directo por ID.
 * @param {string} id
 * @returns {Promise<object | null>}
 */
export async function fetchLaunchById(id) {
  const key = String(id || '').trim();
  if (!key) {
    return null;
  }

  if (launchByIdCache.has(key)) {
    return launchByIdCache.get(key);
  }

  const url = `${API_BASE_URL}${encodeURIComponent(key)}/`;
  const launch = await fetchJsonWithTimeout(url);

  if (launch && launch.id) {
    launchByIdCache.set(String(launch.id), launch);
  }

  return launch;
}
