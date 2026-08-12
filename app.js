import { evaluateStatus } from './src/geo.js';
import {
  createLocationProvider,
  parseSearch,
} from './src/location.js';
import {
  addLastVisibleOverlay,
  addRegions,
  createMap,
  createUserLayer,
} from './src/map.js';

const chipEl = document.querySelector('#status-chip');
const hintEl = document.querySelector('#hint');
const locateBtn = document.querySelector('#locate-btn');

/** @type {(() => void) | null} */
let stopProvider = null;
/** @type {import('./src/map.js').createUserLayer extends Function ? ReturnType<typeof createUserLayer> : any} */
let userLayer = null;
/** @type {any} */
let map = null;
/** @type {GeoJSON.FeatureCollection | null} */
let regions = null;

function setChip(state, message) {
  if (!chipEl) return;
  chipEl.dataset.state = state;
  chipEl.textContent = message;
}

function preferredHint(collection) {
  const order = [...collection.features]
    .sort(
      (a, b) =>
        a.properties.practical_rank - b.properties.practical_rank ||
        a.properties.region_id - b.properties.region_id,
    )
    .map((f) => `R${f.properties.region_id}`);
  return `Preferred areas: ${order.join(' > ')}`;
}

function applyFix(fix) {
  if (!regions) return;
  const status = evaluateStatus(
    fix.lat,
    fix.lon,
    regions,
    fix.accuracyM,
  );
  setChip(status.state, status.message);
  userLayer?.setFix(fix);
}

function startProvider() {
  if (stopProvider) {
    stopProvider();
    stopProvider = null;
  }
  const provider = createLocationProvider(parseSearch(location.search));
  stopProvider = provider.start(applyFix, () => {
    setChip('error', 'Location unavailable');
    userLayer?.clear();
  });
}

async function main() {
  const res = await fetch('./data/regions.geojson');
  if (!res.ok) {
    setChip('error', 'Location unavailable');
    throw new Error(`Failed to load regions: ${res.status}`);
  }
  regions = await res.json();
  if (hintEl) hintEl.textContent = preferredHint(regions);

  const first = regions.features[0];
  const center = {
    lat: 52.47,
    lon: 13.41,
  };
  // Prefer R4 centroid-ish from first ring average if available
  const r4 = regions.features.find((f) => f.properties.region_id === 4);
  if (r4?.geometry?.type === 'Polygon') {
    const ring = r4.geometry.coordinates[0];
    center.lat = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    center.lon = ring.reduce((s, p) => s + p[0], 0) / ring.length;
  } else if (first) {
    void first;
  }

  map = createMap('map', { ...center, zoom: 16 });
  addLastVisibleOverlay(map, {
    url: './data/last-visible-minutes.png',
    bounds: [
      [52.465951134676416, 13.398395854485463],
      [52.47927482730402, 13.420645999669652],
    ],
  });
  addRegions(map, regions);
  userLayer = createUserLayer(map);

  locateBtn?.addEventListener('click', () => {
    startProvider();
    // If mock/query already placed a fix, also recentre
  });

  startProvider();
}

main().catch((err) => {
  console.error(err);
  setChip('error', 'Location unavailable');
});
