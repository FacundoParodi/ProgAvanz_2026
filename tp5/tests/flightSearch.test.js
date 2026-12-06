import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFlightIndex, sanitizeFlights, searchTrips } from '../src/domain/flightSearch.js';
import { formatDuration, parseCalendarDate } from '../src/utils/formatters.js';
import { getAirportInfo } from '../src/data/airports.js';
import { createAppServer, loadFlightIndexFromFile } from '../server.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TP5_ROOT = path.resolve(__dirname, '..');

test('parseCalendarDate soporta YYYY-MM-DD e ISO-8601 y rechaza fechas inexistentes', () => {
  const plain = parseCalendarDate('2026-07-15');
  assert.equal(plain?.isoDate, '2026-07-15');

  const iso = parseCalendarDate('2026-06-15T01:43:00.000Z');
  assert.equal(iso?.isoDate, '2026-06-15');

  assert.equal(parseCalendarDate('2026-02-30'), null);
  assert.equal(parseCalendarDate('2026-04-31'), null);
  assert.equal(parseCalendarDate('fecha-invalida'), null);
});

test('sanitizeFlights filtra registros sucios y mantiene tramos válidos', () => {
  const clean = sanitizeFlights([
    { origin: 'EPA', destination: 'BRC', price: 300.5, availability: 4, date: '2026-07-10' },
    { origin: 'EPA', destination: 'EPA', price: 200, availability: 4, date: '2026-07-10' },
    { origin: 'EPA', destination: 'BRC', price: -10, availability: 4, date: '2026-07-10' },
    { origin: 'EPA', destination: 'BRC', price: 0, availability: 4, date: '2026-07-10' },
    { origin: 'EPA', destination: 'BRC', price: Number.NaN, availability: 4, date: '2026-07-10' },
    { origin: 'EPA', destination: 'BRC', price: 200, availability: 1.5, date: '2026-07-10' },
    { origin: 'EPA', destination: 'BRC', price: 200, availability: -1, date: '2026-07-10' },
    { origin: 'EPA', destination: 'BRC', price: 200, availability: 2, date: '2026-02-30' },
    { origin: 'BRC', destination: 'EPA', price: 250, availability: 0, date: '2026-07-15T10:00:00.000Z' },
    null,
  ]);

  assert.equal(clean.length, 2);
  assert.equal(clean[0].priceCents, 30050);
  assert.equal(clean[1].availability, 0);
  assert.equal(clean[1].isoDate, '2026-07-15');
});

test('borde exacto de $800.00 en centavos enteros (sin error IEEE-754) y rechazo de $800.01', () => {
  const flights = [
    // 399.90 + 400.10 = 800.00 exactos
    { origin: 'EPA', destination: 'BRC', price: 399.9, availability: 2, date: '2026-07-01' },
    { origin: 'BRC', destination: 'EPA', price: 400.1, availability: 2, date: '2026-07-05' },
    // 399.90 + 400.11 = 800.01 (debe excluirse)
    { origin: 'BRC', destination: 'EPA', price: 400.11, availability: 2, date: '2026-07-08' },
  ];

  const result = searchTrips(flights, { passengers: 1 });
  assert.equal(result.destinations.length, 1);
  assert.equal(result.destinations[0].totalOptions, 1);
  assert.equal(result.destinations[0].bestTrip.pricePerPersonCents, 80000);
  assert.equal(result.destinations[0].bestTrip.nights, 4);
  assert.equal(result.destinations[0].bestTrip.durationFormatted, formatDuration(4));
});

test('exige vuelta.date > ida.date (rechaza mismo día y fechas anteriores) y availability >= N', () => {
  const flights = [
    { origin: 'COR', destination: 'MDZ', price: 200, availability: 3, date: '2026-08-10' },
    // Vuelta antes de la ida -> rechazada
    { origin: 'MDZ', destination: 'COR', price: 200, availability: 4, date: '2026-08-09' },
    // Vuelta mismo día -> rechazada
    { origin: 'MDZ', destination: 'COR', price: 200, availability: 4, date: '2026-08-10' },
    // Vuelta válida 1 noche, pero availability 0 -> rechazada
    { origin: 'MDZ', destination: 'COR', price: 150, availability: 0, date: '2026-08-11' },
    // Vuelta válida 2 noches, availability 2
    { origin: 'MDZ', destination: 'COR', price: 250, availability: 2, date: '2026-08-12' },
  ];

  const forTwo = searchTrips(flights, { origin: 'COR', passengers: 2 });
  assert.equal(forTwo.destinations.length, 1);
  assert.equal(forTwo.destinations[0].bestTrip.nights, 2);
  assert.equal(forTwo.destinations[0].bestTrip.availableSeats, 2);
  assert.equal(forTwo.destinations[0].bestTrip.durationFormatted, '2 noches (3 días)');

  // Con 3 pasajeros saliendo desde COR no hay asientos suficientes en la vuelta (availability = 2) -> 0 viajes a ningún precio
  const forThree = searchTrips(flights, { origin: 'COR', passengers: 3 });
  assert.equal(forThree.destinations.length, 0);
  assert.equal(forThree.fallbackSuggestions.length, 0);
});

test('groupCap=true aplica el tope de $800 al total del grupo y activa fallback de 3 opciones cercanas', () => {
  const flights = [
    { origin: 'EPA', destination: 'BRC', price: 250, availability: 4, date: '2026-09-01' },
    { origin: 'BRC', destination: 'EPA', price: 260, availability: 4, date: '2026-09-05' },
    { origin: 'BRC', destination: 'EPA', price: 280, availability: 4, date: '2026-09-07' },
    { origin: 'BRC', destination: 'EPA', price: 300, availability: 4, date: '2026-09-09' },
    { origin: 'BRC', destination: 'EPA', price: 350, availability: 4, date: '2026-09-12' },
  ];

  // Por persona: 250 + 260 = 510 <= 800 (hay resultados)
  const perPerson = searchTrips(flights, { passengers: 2, groupCap: false });
  assert.equal(perPerson.destinations.length, 1);
  assert.equal(perPerson.fallbackSuggestions.length, 0);

  // Tope grupal para 2 personas: max por persona = 400. El más barato es 510 (> 400) -> 0 destinos y 3 fallback
  const groupMode = searchTrips(flights, { passengers: 2, groupCap: true });
  assert.equal(groupMode.destinations.length, 0);
  assert.equal(groupMode.fallbackSuggestions.length, 3);
  assert.equal(groupMode.fallbackSuggestions[0].pricePerPersonCents, 51000);
  assert.equal(groupMode.fallbackSuggestions[0].groupPriceCents, 102000);
  assert.equal(groupMode.fallbackSuggestions[1].pricePerPersonCents, 53000);
  assert.equal(groupMode.fallbackSuggestions[2].pricePerPersonCents, 55000);
});

test('getAirportInfo aplica fallback seguro ante códigos IATA desconocidos', () => {
  const unknown = getAirportInfo('ZZZ');
  assert.equal(unknown.code, 'ZZZ');
  assert.equal(unknown.city, 'ZZZ');
  assert.deepEqual(unknown.tags, []);
});

test('servidor HTTP (node:http): GET /api/trips, validación 400, MIME y protección anti path-traversal', async () => {
  const flightIndex = await loadFlightIndexFromFile(path.join(TP5_ROOT, 'dataset.json'));
  const server = createAppServer(flightIndex, path.join(TP5_ROOT, 'public'));

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const rawGet = (rawPath) =>
    new Promise((resolve, reject) => {
      const req = http.request(
        { hostname: '127.0.0.1', port, path: rawPath, method: 'GET' },
        (res) => {
          let body = '';
          res.setEncoding('utf8');
          res.on('data', (chunk) => {
            body += chunk;
          });
          res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
        }
      );
      req.on('error', reject);
      req.end();
    });

  try {
    // 1. GET /api/trips exitoso sobre dataset real
    const okRes = await fetch(`${baseUrl}/api/trips?origin=ALL&passengers=1&sort=price`);
    assert.equal(okRes.status, 200);
    assert.match(okRes.headers.get('content-type') || '', /application\/json/);
    const data = await okRes.json();
    assert.ok(data.meta.origins.length > 0);
    assert.ok(data.destinations.length > 0);
    assert.ok(data.destinations[0].bestTrip.pricePerPersonCents <= 80000);

    // 2. Validación 400 Bad Request ante parámetros inválidos
    const badPax = await fetch(`${baseUrl}/api/trips?passengers=9`);
    assert.equal(badPax.status, 400);

    const badOrigin = await fetch(`${baseUrl}/api/trips?origin=INVALID`);
    assert.equal(badOrigin.status, 400);

    const badSort = await fetch(`${baseUrl}/api/trips?sort=random`);
    assert.equal(badSort.status, 400);

    // 3. Archivos estáticos con tipos MIME correctos
    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    assert.match(htmlRes.headers.get('content-type') || '', /text\/html/);

    const jsRes = await fetch(`${baseUrl}/main.js`);
    assert.equal(jsRes.status, 200);
    assert.match(jsRes.headers.get('content-type') || '', /application\/javascript/);

    const cssRes = await fetch(`${baseUrl}/styles/main.css`);
    assert.equal(cssRes.status, 200);
    assert.match(cssRes.headers.get('content-type') || '', /text\/css/);

    // 4. Protección contra path traversal (nunca expone server.js ni dataset.json)
    const traversal1 = await rawGet('/../server.js');
    assert.equal(traversal1.status, 403);

    const traversal2 = await rawGet('/%2e%2e/dataset.json');
    assert.equal(traversal2.status, 403);

    // 5. Índice limpio sobre dataset real tiene los 4 aeropuertos esperados
    const indexCheck = buildFlightIndex(
      JSON.parse(await (await import('node:fs/promises')).readFile(path.join(TP5_ROOT, 'dataset.json'), 'utf8'))
    );
    assert.equal(indexCheck.totalRecords, 1035);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
