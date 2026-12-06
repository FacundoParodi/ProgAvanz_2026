import { renderError, renderLoading, renderTripsResponse } from './ui/homeView.js';

const state = {
  origin: 'ALL',
  passengers: 1,
  groupCap: false,
  tag: '',
  sort: 'price',
  originsLoaded: false,
};

const originSelect = document.getElementById('origin-select');
const tagSelect = document.getElementById('tag-select');
const sortSelect = document.getElementById('sort-select');
const groupCapCheckbox = document.getElementById('group-cap-checkbox');
const groupCapLabel = groupCapCheckbox.closest('.checkbox-control');
const passengerButtons = [...document.querySelectorAll('.pax-btn')];
const summaryBar = document.getElementById('summary-bar');
const resultsRoot = document.getElementById('results-root');
const datasetNote = document.getElementById('dataset-note');

function syncControls() {
  originSelect.value = state.origin;
  tagSelect.value = state.tag;
  sortSelect.value = state.sort;
  groupCapCheckbox.checked = state.groupCap;

  const isSinglePassenger = state.passengers === 1;
  groupCapCheckbox.disabled = isSinglePassenger;
  groupCapLabel.classList.toggle('is-disabled', isSinglePassenger);
  if (isSinglePassenger && state.groupCap) {
    state.groupCap = false;
    groupCapCheckbox.checked = false;
  }

  for (const btn of passengerButtons) {
    const value = Number(btn.dataset.passengers);
    const active = value === state.passengers;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  }
}

function populateOrigins(origins) {
  if (state.originsLoaded || !Array.isArray(origins)) {
    return;
  }
  const current = state.origin;
  originSelect.replaceChildren();

  const allOpt = document.createElement('option');
  allOpt.value = 'ALL';
  allOpt.textContent = 'Desde cualquier origen';
  originSelect.append(allOpt);

  for (const item of origins) {
    const opt = document.createElement('option');
    opt.value = item.code;
    opt.textContent = `${item.city} (${item.region})`;
    originSelect.append(opt);
  }

  originSelect.value = current;
  state.originsLoaded = true;
}

function resetFilters() {
  state.origin = 'ALL';
  state.passengers = 1;
  state.groupCap = false;
  state.tag = '';
  state.sort = 'price';
  syncControls();
  fetchAndRenderTrips();
}

async function fetchAndRenderTrips() {
  renderLoading(resultsRoot, summaryBar);

  const params = new URLSearchParams({
    origin: state.origin,
    passengers: String(state.passengers),
    groupCap: String(state.groupCap),
    sort: state.sort,
  });
  if (state.tag) {
    params.set('tag', state.tag);
  }

  try {
    const response = await fetch(`/api/trips?${params.toString()}`);
    const payload = await response.json();

    if (!response.ok) {
      throw new Error(payload?.error || `Error del servidor (${response.status}).`);
    }

    populateOrigins(payload.meta?.origins);
    renderTripsResponse(resultsRoot, summaryBar, datasetNote, payload, resetFilters);
  } catch (err) {
    renderError(
      resultsRoot,
      summaryBar,
      err instanceof Error ? err.message : 'No se pudo conectar con el servidor local.',
      fetchAndRenderTrips
    );
  }
}

originSelect.addEventListener('change', () => {
  state.origin = originSelect.value;
  fetchAndRenderTrips();
});

tagSelect.addEventListener('change', () => {
  state.tag = tagSelect.value;
  fetchAndRenderTrips();
});

sortSelect.addEventListener('change', () => {
  state.sort = sortSelect.value;
  fetchAndRenderTrips();
});

groupCapCheckbox.addEventListener('change', () => {
  state.groupCap = groupCapCheckbox.checked;
  fetchAndRenderTrips();
});

for (const btn of passengerButtons) {
  btn.addEventListener('click', () => {
    const nextPassengers = Number(btn.dataset.passengers);
    if (nextPassengers === state.passengers) {
      return;
    }
    state.passengers = nextPassengers;
    syncControls();
    fetchAndRenderTrips();
  });
}

syncControls();
fetchAndRenderTrips();
