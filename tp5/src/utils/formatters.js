const MS_PER_DAY = 86_400_000;

const dateFormatter = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const priceFormatter = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Extrae y valida una fecha calendario YYYY-MM-DD a partir de un string
 * en formato "YYYY-MM-DD" o ISO-8601 ("YYYY-MM-DDTHH:mm:ss.sssZ").
 * Devuelve { isoDate, utcMs } o null si la fecha es inválida o inexistente (ej. 2026-02-30).
 */
export function parseCalendarDate(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2}))?$/.exec(
    trimmed
  );
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const utcMs = Date.UTC(year, month - 1, day);
  const check = new Date(utcMs);

  // Verifica que el calendario real coincida (descarta 2026-02-30, 2026-04-31, etc.)
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  // Si incluía hora ISO, valida también que el timestamp completo sea parseable
  if (trimmed.length > 10 && Number.isNaN(Date.parse(trimmed))) {
    return null;
  }

  const isoDate = `${match[1]}-${match[2]}-${match[3]}`;
  return { isoDate, utcMs };
}

/**
 * Calcula la cantidad exacta de noches entre dos timestamps UTC de medianoche.
 */
export function diffNightsUtc(outboundUtcMs, returnUtcMs) {
  return Math.round((returnUtcMs - outboundUtcMs) / MS_PER_DAY);
}

/**
 * Formatea una fecha YYYY-MM-DD en español (Argentina) fijando timeZone: 'UTC'
 * para evitar desfases de un día por huso horario local.
 */
export function formatDateEs(isoDate) {
  const parsed = parseCalendarDate(isoDate);
  if (!parsed) {
    return String(isoDate ?? '');
  }
  return dateFormatter.format(new Date(parsed.utcMs));
}

/**
 * Formatea la duración de estadía de forma inequívoca: "X noches (X+1 días)".
 */
export function formatDuration(nights) {
  const days = nights + 1;
  const nightLabel = nights === 1 ? 'noche' : 'noches';
  const dayLabel = days === 1 ? 'día' : 'días';
  return `${nights} ${nightLabel} (${days} ${dayLabel})`;
}

/**
 * Convierte un precio Float a centavos enteros exactos para evitar errores IEEE-754.
 */
export function toCents(price) {
  return Math.round(price * 100);
}

/**
 * Formatea un monto en centavos enteros respetando el símbolo literal "$" del enunciado.
 */
export function formatPriceFromCents(cents) {
  return `$${priceFormatter.format(cents / 100)}`;
}
