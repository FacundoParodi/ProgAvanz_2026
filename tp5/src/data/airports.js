/**
 * Diccionario estático de aeropuertos reales relevados en dataset.json (Paso 0)
 * más aeropuertos frecuentes de Argentina y alrededores, con fallback seguro.
 */
export const AIRPORTS = Object.freeze({
  EPA: Object.freeze({
    code: 'EPA',
    city: 'Buenos Aires (El Palomar)',
    region: 'Buenos Aires, Argentina',
    tags: Object.freeze(['Ciudad']),
  }),
  COR: Object.freeze({
    code: 'COR',
    city: 'Córdoba',
    region: 'Córdoba, Argentina',
    tags: Object.freeze(['Sierras', 'Ciudad']),
  }),
  BRC: Object.freeze({
    code: 'BRC',
    city: 'San Carlos de Bariloche',
    region: 'Río Negro, Argentina',
    tags: Object.freeze(['Montaña']),
  }),
  MDZ: Object.freeze({
    code: 'MDZ',
    city: 'Mendoza',
    region: 'Mendoza, Argentina',
    tags: Object.freeze(['Montaña', 'Sierras']),
  }),
  MDQ: Object.freeze({
    code: 'MDQ',
    city: 'Mar del Plata',
    region: 'Buenos Aires, Argentina',
    tags: Object.freeze(['Mar', 'Ciudad']),
  }),
});

export const AVAILABLE_TAGS = Object.freeze(['Sierras', 'Montaña', 'Mar', 'Ciudad']);

/**
 * Devuelve los metadatos legibles de un código IATA.
 * Si aparece un código no catalogado, aplica un fallback defensivo sin romper la app.
 */
export function getAirportInfo(iataCode) {
  const normalized = typeof iataCode === 'string' ? iataCode.trim().toUpperCase() : '';
  if (AIRPORTS[normalized]) {
    return AIRPORTS[normalized];
  }
  return {
    code: normalized || 'N/D',
    city: normalized || 'Destino sin nombre',
    region: 'Argentina y alrededores',
    tags: [],
  };
}
