import { AVAILABLE_TAGS, getAirportInfo } from '../data/airports.js';
import {
  diffNightsUtc,
  formatDateEs,
  formatDuration,
  formatPriceFromCents,
  parseCalendarDate,
  toCents,
} from '../utils/formatters.js';

export const DEFAULT_BUDGET = 800;
export const DEFAULT_MAX_OPTIONS_PER_DESTINATION = 30;
export const FALLBACK_LIMIT = 3;
export const VALID_SORTS = Object.freeze(['price', 'nights', 'date']);

/**
 * Valida defensivamente los registros crudos de dataset.json y normaliza
 * precios a centavos enteros y fechas a calendario UTC (YYYY-MM-DD).
 */
export function sanitizeFlights(rawRecords) {
  if (!Array.isArray(rawRecords)) {
    throw new Error('El dataset debe ser un arreglo JSON de tramos de vuelo.');
  }

  const clean = [];

  for (const record of rawRecords) {
    if (!record || typeof record !== 'object') {
      continue;
    }

    const origin = typeof record.origin === 'string' ? record.origin.trim().toUpperCase() : '';
    const destination =
      typeof record.destination === 'string' ? record.destination.trim().toUpperCase() : '';

    if (!origin || !destination || origin === destination) {
      continue;
    }

    if (typeof record.price !== 'number' || !Number.isFinite(record.price) || record.price <= 0) {
      continue;
    }

    if (
      typeof record.availability !== 'number' ||
      !Number.isInteger(record.availability) ||
      record.availability < 0
    ) {
      continue;
    }

    const parsedDate = parseCalendarDate(record.date);
    if (!parsedDate) {
      continue;
    }

    clean.push({
      origin,
      destination,
      priceCents: toCents(record.price),
      availability: record.availability,
      isoDate: parsedDate.isoDate,
      utcMs: parsedDate.utcMs,
    });
  }

  return clean;
}

/**
 * Pre-indexa los tramos limpios en una sola pasada O(N) agrupando por ruta "ORIGEN->DESTINO"
 * y ordenando cada lista por precio ascendente para habilitar early exit al emparejar.
 */
export function buildFlightIndex(rawOrCleanFlights) {
  const flights =
    Array.isArray(rawOrCleanFlights) &&
    rawOrCleanFlights.length > 0 &&
    typeof rawOrCleanFlights[0]?.priceCents === 'number'
      ? rawOrCleanFlights
      : sanitizeFlights(rawOrCleanFlights);

  const byRoute = new Map();
  const originCodes = new Set();
  let minDate = null;
  let maxDate = null;

  for (const flight of flights) {
    const routeKey = `${flight.origin}->${flight.destination}`;
    let list = byRoute.get(routeKey);
    if (!list) {
      list = [];
      byRoute.set(routeKey, list);
    }
    list.push(flight);
    originCodes.add(flight.origin);

    if (minDate === null || flight.isoDate < minDate) {
      minDate = flight.isoDate;
    }
    if (maxDate === null || flight.isoDate > maxDate) {
      maxDate = flight.isoDate;
    }
  }

  // Ordenar cada ruta por precio ascendente (y fecha ascendente como desempate)
  for (const list of byRoute.values()) {
    list.sort((a, b) => a.priceCents - b.priceCents || a.isoDate.localeCompare(b.isoDate));
  }

  const origins = [...originCodes]
    .sort()
    .map((code) => {
      const info = getAirportInfo(code);
      return {
        code: info.code,
        city: info.city,
        region: info.region,
      };
    });

  return {
    byRoute,
    origins,
    totalRecords: flights.length,
    dateRange: minDate
      ? {
          minDate,
          maxDate,
          minDateFormatted: formatDateEs(minDate),
          maxDateFormatted: formatDateEs(maxDate),
        }
      : null,
  };
}

function compareTrips(a, b, sort) {
  if (sort === 'nights') {
    return (
      b.nights - a.nights ||
      a.pricePerPersonCents - b.pricePerPersonCents ||
      a.outboundDate.localeCompare(b.outboundDate)
    );
  }
  if (sort === 'date') {
    return (
      a.outboundDate.localeCompare(b.outboundDate) ||
      a.pricePerPersonCents - b.pricePerPersonCents ||
      b.nights - a.nights
    );
  }
  // Por defecto: 'price'
  return (
    a.pricePerPersonCents - b.pricePerPersonCents ||
    b.nights - a.nights ||
    a.outboundDate.localeCompare(b.outboundDate)
  );
}

function toTripDto(trip, passengers, includeRouteInfo = false) {
  const dto = {
    outboundDate: trip.outboundDate,
    outboundDateFormatted: formatDateEs(trip.outboundDate),
    returnDate: trip.returnDate,
    returnDateFormatted: formatDateEs(trip.returnDate),
    nights: trip.nights,
    days: trip.nights + 1,
    durationFormatted: formatDuration(trip.nights),
    outboundPriceCents: trip.outboundPriceCents,
    outboundPriceFormatted: formatPriceFromCents(trip.outboundPriceCents),
    returnPriceCents: trip.returnPriceCents,
    returnPriceFormatted: formatPriceFromCents(trip.returnPriceCents),
    pricePerPersonCents: trip.pricePerPersonCents,
    pricePerPersonFormatted: formatPriceFromCents(trip.pricePerPersonCents),
    groupPriceCents: trip.groupPriceCents,
    groupPriceFormatted: formatPriceFromCents(trip.groupPriceCents),
    availableSeats: trip.availableSeats,
    passengers,
  };

  if (includeRouteInfo) {
    dto.origin = getAirportInfo(trip.originCode);
    dto.destination = getAirportInfo(trip.destinationCode);
  }

  return dto;
}

/**
 * Busca viajes ida y vuelta directos (A -> B y B -> A) aplicando presupuesto en centavos exactos,
 * early exit, agrupación por destino y segunda pasada acotada para fallback si hay 0 destinos.
 */
export function searchTrips(indexOrRawFlights, params = {}) {
  const index =
    indexOrRawFlights && indexOrRawFlights.byRoute instanceof Map
      ? indexOrRawFlights
      : buildFlightIndex(indexOrRawFlights);

  const origin =
    typeof params.origin === 'string' && params.origin.trim()
      ? params.origin.trim().toUpperCase()
      : 'ALL';
  const passengers = Number.isInteger(params.passengers) ? params.passengers : 1;
  const groupCap = Boolean(params.groupCap);
  const tag = typeof params.tag === 'string' ? params.tag.trim() : '';
  const sort = VALID_SORTS.includes(params.sort) ? params.sort : 'price';
  const budget =
    typeof params.budget === 'number' && Number.isFinite(params.budget) && params.budget > 0
      ? params.budget
      : DEFAULT_BUDGET;
  const maxOptionsPerDestination =
    Number.isInteger(params.maxOptionsPerDestination) && params.maxOptionsPerDestination > 0
      ? params.maxOptionsPerDestination
      : DEFAULT_MAX_OPTIONS_PER_DESTINATION;

  const budgetCents = toCents(budget);
  const maxPairCents = groupCap ? Math.floor(budgetCents / passengers) : budgetCents;

  const eligibleRoutePairs = [];
  const destinations = [];
  let totalTripsFound = 0;

  for (const [routeKey, outboundList] of index.byRoute.entries()) {
    const [originCode, destinationCode] = routeKey.split('->');

    if (origin !== 'ALL' && originCode !== origin) {
      continue;
    }

    const reverseList = index.byRoute.get(`${destinationCode}->${originCode}`);
    if (!reverseList || reverseList.length === 0) {
      continue;
    }

    const destInfo = getAirportInfo(destinationCode);
    if (tag && !destInfo.tags.includes(tag)) {
      continue;
    }

    const validOutbounds = outboundList.filter((f) => f.availability >= passengers);
    const validReturns = reverseList.filter((f) => f.availability >= passengers);

    if (validOutbounds.length === 0 || validReturns.length === 0) {
      continue;
    }

    eligibleRoutePairs.push({
      originCode,
      destinationCode,
      validOutbounds,
      validReturns,
    });

    const matches = [];
    const cheapestReturnCents = validReturns[0].priceCents;

    for (const out of validOutbounds) {
      // Early exit externo: como ambos arreglos están ordenados por precio ascendente,
      // ningún tramo restante podrá quedar dentro del presupuesto.
      if (out.priceCents + cheapestReturnCents > maxPairCents) {
        break;
      }

      for (const ret of validReturns) {
        const pairCents = out.priceCents + ret.priceCents;

        // Early exit interno
        if (pairCents > maxPairCents) {
          break;
        }

        // Regla P7: vuelta estrictamente posterior a la ida (mínimo 1 noche)
        if (ret.isoDate <= out.isoDate) {
          continue;
        }

        matches.push({
          originCode,
          destinationCode,
          outboundDate: out.isoDate,
          returnDate: ret.isoDate,
          nights: diffNightsUtc(out.utcMs, ret.utcMs),
          outboundPriceCents: out.priceCents,
          returnPriceCents: ret.priceCents,
          pricePerPersonCents: pairCents,
          groupPriceCents: pairCents * passengers,
          availableSeats: Math.min(out.availability, ret.availability),
        });
      }
    }

    if (matches.length > 0) {
      matches.sort((a, b) => compareTrips(a, b, sort));
      totalTripsFound += matches.length;

      destinations.push({
        routeKey: `${originCode}<->${destinationCode}`,
        origin: getAirportInfo(originCode),
        destination: destInfo,
        totalOptions: matches.length,
        bestTrip: toTripDto(matches[0], passengers),
        options: matches
          .slice(0, maxOptionsPerDestination)
          .map((trip) => toTripDto(trip, passengers)),
      });
    }
  }

  destinations.sort((a, b) => compareTrips(a.bestTrip, b.bestTrip, sort));

  // Regla P12: Segunda pasada acotada SOLO si no hubo ningún destino dentro del presupuesto
  const fallbackCandidates = [];
  if (destinations.length === 0 && eligibleRoutePairs.length > 0) {
    let worstKeptCents = Infinity;

    for (const pair of eligibleRoutePairs) {
      const { originCode, destinationCode, validOutbounds, validReturns } = pair;
      const cheapestReturnCents = validReturns[0].priceCents;

      for (const out of validOutbounds) {
        if (
          fallbackCandidates.length >= FALLBACK_LIMIT &&
          out.priceCents + cheapestReturnCents > worstKeptCents
        ) {
          break;
        }

        for (const ret of validReturns) {
          const pairCents = out.priceCents + ret.priceCents;

          if (fallbackCandidates.length >= FALLBACK_LIMIT && pairCents > worstKeptCents) {
            break;
          }

          if (pairCents <= maxPairCents || ret.isoDate <= out.isoDate) {
            continue;
          }

          fallbackCandidates.push({
            originCode,
            destinationCode,
            outboundDate: out.isoDate,
            returnDate: ret.isoDate,
            nights: diffNightsUtc(out.utcMs, ret.utcMs),
            outboundPriceCents: out.priceCents,
            returnPriceCents: ret.priceCents,
            pricePerPersonCents: pairCents,
            groupPriceCents: pairCents * passengers,
            availableSeats: Math.min(out.availability, ret.availability),
          });

          fallbackCandidates.sort((a, b) => compareTrips(a, b, 'price'));
          if (fallbackCandidates.length > FALLBACK_LIMIT) {
            fallbackCandidates.length = FALLBACK_LIMIT;
          }
          if (fallbackCandidates.length === FALLBACK_LIMIT) {
            worstKeptCents = fallbackCandidates[FALLBACK_LIMIT - 1].pricePerPersonCents;
          }
        }
      }
    }
  }

  const fallbackSuggestions = fallbackCandidates.map((trip) => toTripDto(trip, passengers, true));

  return {
    meta: {
      origins: index.origins,
      availableTags: AVAILABLE_TAGS,
      dateRange: index.dateRange,
      totalDestinations: destinations.length,
      totalTripsFound,
      budgetApplied: {
        budgetCents,
        budgetFormatted: formatPriceFromCents(budgetCents),
        perPersonMaxCents: maxPairCents,
        perPersonMaxFormatted: formatPriceFromCents(maxPairCents),
        passengers,
        groupCap,
        modeLabel: groupCap
          ? `Hasta ${formatPriceFromCents(budgetCents)} en total para ${passengers} ${
              passengers === 1 ? 'persona' : 'personas'
            }`
          : `Hasta ${formatPriceFromCents(budgetCents)} por persona (ida y vuelta)`,
      },
      filters: {
        origin,
        passengers,
        groupCap,
        tag,
        sort,
      },
    },
    destinations,
    fallbackSuggestions,
  };
}
