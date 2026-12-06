function createElement(tag, className, text) {
  const el = document.createElement(tag);
  if (className) {
    el.className = className;
  }
  if (text !== undefined) {
    el.textContent = text;
  }
  return el;
}

function renderAnswerRow(label, value) {
  const row = createElement('div', 'answer-row');
  row.append(createElement('dt', '', label), createElement('dd', '', value));
  return row;
}

function buildOptionItem(option, passengers) {
  const li = createElement('li', 'option-item');

  const left = createElement('div');
  left.append(
    createElement(
      'div',
      'option-dates',
      `${option.outboundDateFormatted} → ${option.returnDateFormatted}`
    ),
    createElement(
      'div',
      'option-meta',
      `${option.durationFormatted} · ${option.availableSeats} ${
        option.availableSeats === 1 ? 'asiento libre' : 'asientos libres'
      } · Ida ${option.outboundPriceFormatted} + Vuelta ${option.returnPriceFormatted}`
    )
  );

  const right = createElement('div', 'option-price');
  right.append(createElement('div', '', `${option.pricePerPersonFormatted} / pers.`));
  if (passengers > 1) {
    right.append(
      createElement('div', 'option-meta', `Total (${passengers}): ${option.groupPriceFormatted}`)
    );
  }

  li.append(left, right);
  return li;
}

function buildDestinationCard(destGroup, passengers) {
  const { origin, destination, bestTrip, totalOptions, options } = destGroup;
  const card = createElement('article', 'destination-card');

  const header = createElement('div', 'card-header');
  const titleGroup = createElement('div');
  titleGroup.append(
    createElement('h2', 'destination-title', destination.city),
    createElement('p', 'destination-region', destination.region),
    createElement('span', 'origin-pill', `Saliendo desde ${origin.city}`)
  );

  const priceBox = createElement('div', 'price-box');
  priceBox.append(
    createElement('span', 'price-value', bestTrip.pricePerPersonFormatted),
    createElement('span', 'price-caption', 'ida y vuelta por persona')
  );
  if (passengers > 1) {
    priceBox.append(
      createElement(
        'span',
        'price-group-note',
        `Total ${passengers} personas: ${bestTrip.groupPriceFormatted}`
      )
    );
  }
  header.append(titleGroup, priceBox);
  card.append(header);

  if (Array.isArray(destination.tags) && destination.tags.length > 0) {
    const tagsRow = createElement('div', 'tags-row');
    for (const tag of destination.tags) {
      tagsRow.append(createElement('span', 'tag-chip', tag));
    }
    card.append(tagsRow);
  }

  const answers = createElement('dl', 'answers-list');
  answers.append(
    renderAnswerRow('Qué día salís', bestTrip.outboundDateFormatted),
    renderAnswerRow('Qué día volvés', bestTrip.returnDateFormatted),
    renderAnswerRow('Por cuánto tiempo', bestTrip.durationFormatted)
  );
  card.append(answers);

  const seatsText =
    bestTrip.availableSeats >= 4
      ? `Hay ${bestTrip.availableSeats} asientos libres (pueden viajar los 4)`
      : `Hay ${bestTrip.availableSeats} ${
          bestTrip.availableSeats === 1 ? 'asiento libre' : 'asientos libres'
        } en esta fecha`;
  card.append(createElement('div', 'seats-badge', seatsText));

  const toggleBtn = createElement(
    'button',
    'btn-primary',
    `Ver fechas y precios (${totalOptions} ${totalOptions === 1 ? 'opción' : 'opciones'})`
  );
  toggleBtn.type = 'button';
  toggleBtn.setAttribute('aria-expanded', 'false');

  const optionsPanel = createElement('div', 'options-panel');
  optionsPanel.hidden = true;

  const shownNote =
    totalOptions > options.length
      ? `Mostrando las ${options.length} mejores opciones de ${totalOptions} combinaciones disponibles según el orden elegido.`
      : `Mostrando todas las ${totalOptions} combinaciones disponibles para este destino.`;
  optionsPanel.append(createElement('p', 'options-note', shownNote));

  const list = createElement('ul', 'options-list');
  for (const opt of options) {
    list.append(buildOptionItem(opt, passengers));
  }
  optionsPanel.append(list);

  toggleBtn.addEventListener('click', () => {
    const isExpanded = !optionsPanel.hidden;
    optionsPanel.hidden = isExpanded;
    toggleBtn.setAttribute('aria-expanded', String(!isExpanded));
    toggleBtn.textContent = isExpanded
      ? `Ver fechas y precios (${totalOptions} ${totalOptions === 1 ? 'opción' : 'opciones'})`
      : 'Ocultar lista de fechas';
  });

  card.append(toggleBtn, optionsPanel);
  return card;
}

function buildFallbackCard(trip, passengers) {
  const card = createElement('article', 'destination-card');

  const header = createElement('div', 'card-header');
  const titleGroup = createElement('div');
  titleGroup.append(
    createElement('h3', 'destination-title', trip.destination.city),
    createElement('p', 'destination-region', trip.destination.region),
    createElement('span', 'origin-pill', `Saliendo desde ${trip.origin.city}`)
  );

  const priceBox = createElement('div', 'price-box');
  priceBox.append(
    createElement('span', 'price-value', trip.pricePerPersonFormatted),
    createElement('span', 'price-caption', 'ida y vuelta por persona')
  );
  if (passengers > 1) {
    priceBox.append(
      createElement(
        'span',
        'price-group-note',
        `Total ${passengers} personas: ${trip.groupPriceFormatted}`
      )
    );
  }
  header.append(titleGroup, priceBox);

  const answers = createElement('dl', 'answers-list');
  answers.append(
    renderAnswerRow('Qué día salís', trip.outboundDateFormatted),
    renderAnswerRow('Qué día volvés', trip.returnDateFormatted),
    renderAnswerRow('Por cuánto tiempo', trip.durationFormatted)
  );

  const seatsBadge = createElement(
    'div',
    'seats-badge',
    `Hay ${trip.availableSeats} ${
      trip.availableSeats === 1 ? 'asiento libre' : 'asientos libres'
    } en esta fecha`
  );

  card.append(header, answers, seatsBadge);
  return card;
}

export function renderLoading(resultsRoot, summaryBar) {
  summaryBar.textContent = 'Buscando opciones de viaje...';
  resultsRoot.replaceChildren(createElement('div', 'state-box', 'Cargando destinos disponibles...'));
}

export function renderError(resultsRoot, summaryBar, message, onRetry) {
  summaryBar.textContent = 'No se pudieron cargar los viajes.';
  const box = createElement('div', 'state-box is-error');
  box.append(
    createElement('h2', '', 'Ocurrió un problema al buscar los viajes'),
    createElement('p', '', message)
  );
  const retryBtn = createElement('button', 'btn-secondary', 'Reintentar');
  retryBtn.type = 'button';
  retryBtn.addEventListener('click', onRetry);
  box.append(retryBtn);
  resultsRoot.replaceChildren(box);
}

export function renderTripsResponse(resultsRoot, summaryBar, datasetNote, data, onResetFilters) {
  const { meta, destinations, fallbackSuggestions } = data;
  const { passengers, budgetApplied, totalDestinations, totalTripsFound, dateRange } = meta;

  if (dateRange) {
    datasetNote.textContent = `Fechas incluidas en el dataset oficial: del ${dateRange.minDateFormatted} al ${dateRange.maxDateFormatted} (no se ocultan fechas por reloj del sistema). El símbolo "$" respeta la unidad nominal del desafío.`;
  }

  if (destinations.length > 0) {
    summaryBar.textContent = `Encontramos ${totalDestinations} ${
      totalDestinations === 1 ? 'destino' : 'destinos'
    } (${totalTripsFound} combinaciones ida y vuelta) — ${budgetApplied.modeLabel}.`;

    const grid = createElement('div', 'destinations-grid');
    for (const destGroup of destinations) {
      grid.append(buildDestinationCard(destGroup, passengers));
    }
    resultsRoot.replaceChildren(grid);
    return;
  }

  // Caso 1: 0 viajes dentro de $800, pero existen alternativas cercanas por encima del presupuesto
  if (fallbackSuggestions.length > 0) {
    summaryBar.textContent = `No hay viajes dentro de ${budgetApplied.budgetFormatted} con estos filtros (${budgetApplied.modeLabel}).`;

    const fragment = document.createDocumentFragment();
    const notice = createElement('div', 'state-box is-warning');
    notice.append(
      createElement('h2', '', `No encontramos viajes dentro de ${budgetApplied.budgetFormatted}`),
      createElement(
        'p',
        '',
        'Probá cambiar la ciudad de origen, reducir la cantidad de viajeros o destildar el tope para todo el grupo. Mientras tanto, estas son las opciones más baratas cercanas:'
      )
    );
    const resetBtn = createElement('button', 'btn-secondary', 'Ver todos los destinos');
    resetBtn.type = 'button';
    resetBtn.addEventListener('click', onResetFilters);
    notice.append(resetBtn);
    fragment.append(notice);

    const fallbackSection = createElement('div', 'fallback-section');
    fallbackSection.append(
      createElement(
        'h2',
        'fallback-heading',
        `Las ${fallbackSuggestions.length} opciones más baratas cercanas (por encima de ${budgetApplied.budgetFormatted})`
      ),
      createElement(
        'p',
        'fallback-subtitle',
        'Se muestran separadas para que puedas evaluar si conviene ajustar las fechas o el presupuesto.'
      )
    );

    const grid = createElement('div', 'destinations-grid');
    for (const trip of fallbackSuggestions) {
      grid.append(buildFallbackCard(trip, passengers));
    }
    fallbackSection.append(grid);
    fragment.append(fallbackSection);

    resultsRoot.replaceChildren(fragment);
    return;
  }

  // Caso 2: 0 viajes posibles a cualquier precio (ej. gusto sin vuelos o sin asientos suficientes)
  summaryBar.textContent = 'No hay viajes disponibles con esta combinación de filtros.';
  const emptyBox = createElement('div', 'state-box');
  emptyBox.append(
    createElement('h2', '', 'No encontramos viajes posibles a ningún precio'),
    createElement(
      'p',
      '',
      'Con los filtros actuales no existen vuelos ida y vuelta disponibles en el dataset (por ejemplo, ese paisaje no tiene vuelos cargados o no hay suficientes asientos libres).'
    )
  );
  const resetBtn = createElement('button', 'btn-secondary', 'Mostrar todos los destinos');
  resetBtn.type = 'button';
  resetBtn.addEventListener('click', onResetFilters);
  emptyBox.append(resetBtn);
  resultsRoot.replaceChildren(emptyBox);
}
