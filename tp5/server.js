import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { AVAILABLE_TAGS } from './src/data/airports.js';
import { buildFlightIndex, searchTrips, VALID_SORTS } from './src/domain/flightSearch.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_PORT = Number(process.env.PORT) || 3000;
const DEFAULT_DATASET_PATH = path.join(__dirname, 'dataset.json');
const DEFAULT_PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
});

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendText(res, statusCode, message) {
  res.writeHead(statusCode, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(message),
  });
  res.end(message);
}

/**
 * Valida defensivamente los query params de GET /api/trips.
 * Devuelve { ok: true, params } o { ok: false, error }.
 */
export function parseTripsQuery(searchParams) {
  const rawOrigin = searchParams.get('origin');
  let origin = 'ALL';
  if (rawOrigin !== null && rawOrigin.trim() !== '') {
    const normalized = rawOrigin.trim().toUpperCase();
    if (normalized !== 'ALL' && !/^[A-Z]{3}$/.test(normalized)) {
      return {
        ok: false,
        error: 'El parámetro "origin" debe ser "ALL" o un código IATA válido de 3 letras.',
      };
    }
    origin = normalized;
  }

  const rawPassengers = searchParams.get('passengers');
  let passengers = 1;
  if (rawPassengers !== null && rawPassengers.trim() !== '') {
    if (!/^\d+$/.test(rawPassengers.trim())) {
      return {
        ok: false,
        error: 'El parámetro "passengers" debe ser un número entero entre 1 y 4.',
      };
    }
    passengers = Number(rawPassengers.trim());
    if (passengers < 1 || passengers > 4) {
      return {
        ok: false,
        error: 'El parámetro "passengers" debe estar entre 1 y 4 viajeros.',
      };
    }
  }

  const rawGroupCap = searchParams.get('groupCap');
  let groupCap = false;
  if (rawGroupCap !== null && rawGroupCap.trim() !== '') {
    if (rawGroupCap !== 'true' && rawGroupCap !== 'false') {
      return {
        ok: false,
        error: 'El parámetro "groupCap" debe ser "true" o "false".',
      };
    }
    groupCap = rawGroupCap === 'true';
  }

  const rawTag = searchParams.get('tag');
  let tag = '';
  if (rawTag !== null && rawTag.trim() !== '') {
    const trimmedTag = rawTag.trim();
    if (!AVAILABLE_TAGS.includes(trimmedTag)) {
      return {
        ok: false,
        error: `El parámetro "tag" debe ser uno de: ${AVAILABLE_TAGS.join(', ')}.`,
      };
    }
    tag = trimmedTag;
  }

  const rawSort = searchParams.get('sort');
  let sort = 'price';
  if (rawSort !== null && rawSort.trim() !== '') {
    const trimmedSort = rawSort.trim();
    if (!VALID_SORTS.includes(trimmedSort)) {
      return {
        ok: false,
        error: `El parámetro "sort" debe ser uno de: ${VALID_SORTS.join(', ')}.`,
      };
    }
    sort = trimmedSort;
  }

  return {
    ok: true,
    params: { origin, passengers, groupCap, tag, sort },
  };
}

/**
 * Carga y valida dataset.json una única vez al arrancar el servidor.
 */
export async function loadFlightIndexFromFile(datasetPath = DEFAULT_DATASET_PATH) {
  let rawText;
  try {
    rawText = await fs.readFile(datasetPath, 'utf8');
  } catch (err) {
    throw new Error(
      `No se pudo leer el archivo dataset.json en "${datasetPath}". Verificá que exista antes de iniciar el servidor. (${err.message})`
    );
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    throw new Error(`El archivo "${datasetPath}" no contiene un JSON válido. (${err.message})`);
  }

  return buildFlightIndex(parsed);
}

/**
 * Crea el servidor HTTP nativo (node:http) que atiende GET /api/trips
 * y sirve archivos estáticos estrictamente desde public/ con protección anti path-traversal.
 */
export function createAppServer(flightIndex, publicDir = DEFAULT_PUBLIC_DIR) {
  const publicRoot = path.resolve(publicDir);

  return http.createServer(async (req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(res, 405, { error: 'Método HTTP no permitido. Usá GET.' });
        return;
      }

      const rawPathname = (req.url || '/').split('?')[0];
      let decodedRawPathname;
      try {
        decodedRawPathname = decodeURIComponent(rawPathname);
      } catch {
        sendText(res, 400, 'URL malformada.');
        return;
      }

      if (
        rawPathname.includes('\0') ||
        rawPathname.includes('..') ||
        decodedRawPathname.includes('\0') ||
        decodedRawPathname.includes('..')
      ) {
        sendText(res, 403, 'Acceso denegado.');
        return;
      }

      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

      // 1. Endpoint API: GET /api/trips
      if (url.pathname === '/api/trips') {
        const validation = parseTripsQuery(url.searchParams);
        if (!validation.ok) {
          sendJson(res, 400, { error: validation.error });
          return;
        }

        const result = searchTrips(flightIndex, validation.params);
        sendJson(res, 200, result);
        return;
      }

      // 2. Archivos estáticos servidos exclusivamente desde public/
      let decodedPath;
      try {
        decodedPath = decodeURIComponent(url.pathname);
      } catch {
        sendText(res, 400, 'URL malformada.');
        return;
      }

      // Rechazo explícito de secuencias de ascenso de directorio o bytes nulos
      if (decodedPath.includes('\0') || decodedPath.includes('..')) {
        sendText(res, 403, 'Acceso denegado.');
        return;
      }

      const relativePath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
      const resolvedPath = path.resolve(publicRoot, relativePath);

      // Verificación canónica de confinamiento dentro de public/
      if (resolvedPath !== publicRoot && !resolvedPath.startsWith(publicRoot + path.sep)) {
        sendText(res, 403, 'Acceso denegado.');
        return;
      }

      let fileContent;
      try {
        const stat = await fs.stat(resolvedPath);
        if (!stat.isFile()) {
          sendText(res, 404, 'Recurso no encontrado.');
          return;
        }
        fileContent = await fs.readFile(resolvedPath);
      } catch (err) {
        if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')) {
          sendText(res, 404, 'Recurso no encontrado.');
          return;
        }
        throw err;
      }

      const ext = path.extname(resolvedPath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': fileContent.length,
      });
      res.end(req.method === 'HEAD' ? undefined : fileContent);
    } catch (err) {
      console.error('Error inesperado en el servidor:', err);
      if (!res.headersSent) {
        sendJson(res, 500, {
          error: 'Ocurrió un error interno inesperado al procesar la solicitud.',
        });
      }
    }
  });
}

async function startServer() {
  const flightIndex = await loadFlightIndexFromFile(DEFAULT_DATASET_PATH);
  const server = createAppServer(flightIndex, DEFAULT_PUBLIC_DIR);

  server.listen(DEFAULT_PORT, () => {
    console.log(
      `Servidor TP5 Flybondi listo en http://localhost:${DEFAULT_PORT} (${flightIndex.totalRecords} tramos cargados en memoria)`
    );
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startServer().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
