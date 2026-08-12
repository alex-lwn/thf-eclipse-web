/**
 * Leaflet map helpers. Expects global `L` from Leaflet 1.9.
 */

/**
 * @param {typeof globalThis & { L?: any }} [root]
 */
function leaflet(root = globalThis) {
  if (!root.L) throw new Error('Leaflet (L) is not loaded');
  return root.L;
}

/**
 * @param {HTMLElement|string} el
 * @param {{ lat: number, lon: number, zoom?: number }} center
 */
export function createMap(el, center) {
  const L = leaflet();
  const map = L.map(el, { zoomControl: true, attributionControl: true });

  const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 20,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  });

  const satellite = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    {
      maxZoom: 19,
      attribution:
        'Tiles &copy; Esri — Esri, Maxar, Earthstar Geographics, and the GIS User Community',
    },
  );

  osm.addTo(map);
  L.control
    .layers(
      { Map: osm, Satellite: satellite },
      {},
      { position: 'topright', collapsed: true },
    )
    .addTo(map);

  map.setView([center.lat, center.lon], center.zoom ?? 16);
  return map;
}

/**
 * @param {any} map
 * @param {GeoJSON.FeatureCollection} collection
 * @returns {any} layer group
 */
export function addRegions(map, collection) {
  const L = leaflet();
  const group = L.layerGroup().addTo(map);

  const sorted = [...collection.features].sort(
    (a, b) =>
      a.properties.practical_rank - b.properties.practical_rank ||
      a.properties.region_id - b.properties.region_id,
  );

  for (const feature of sorted) {
    const id = feature.properties.region_id;
    const rank = feature.properties.practical_rank;
    const layer = L.geoJSON(feature, {
      style: {
        color: rank === 1 ? '#1b7f4a' : rank === 2 ? '#2f9e44' : '#74b816',
        weight: 2,
        fillColor: rank === 1 ? '#40c057' : '#82c91e',
        fillOpacity: 0.28,
      },
      onEachFeature(f, lyr) {
        lyr.bindTooltip(`R${f.properties.region_id}`, {
          permanent: true,
          direction: 'center',
          className: 'region-label',
        });
      },
    });
    layer.addTo(group);
  }

  try {
    const bounds = L.geoJSON(collection).getBounds();
    if (bounds.isValid()) map.fitBounds(bounds.pad(0.2));
  } catch {
    /* keep default view */
  }

  return group;
}

/**
 * @param {any} map
 * @returns {{ setFix: (fix: {lat:number, lon:number, accuracyM?: number}) => void, clear: () => void }}
 */
export function createUserLayer(map) {
  const L = leaflet();
  let marker = null;
  let ring = null;

  return {
    setFix(fix) {
      const latlng = [fix.lat, fix.lon];
      if (!marker) {
        marker = L.circleMarker(latlng, {
          radius: 7,
          color: '#1c7ed6',
          weight: 2,
          fillColor: '#339af0',
          fillOpacity: 0.95,
        }).addTo(map);
      } else {
        marker.setLatLng(latlng);
      }

      const accuracy =
        typeof fix.accuracyM === 'number' && fix.accuracyM > 0
          ? fix.accuracyM
          : null;
      if (accuracy != null) {
        if (!ring) {
          ring = L.circle(latlng, {
            radius: accuracy,
            color: '#1c7ed6',
            weight: 1,
            fillColor: '#74c0fc',
            fillOpacity: 0.15,
          }).addTo(map);
        } else {
          ring.setLatLng(latlng);
          ring.setRadius(accuracy);
        }
      } else if (ring) {
        map.removeLayer(ring);
        ring = null;
      }

      map.panTo(latlng, { animate: true });
    },
    clear() {
      if (marker) {
        map.removeLayer(marker);
        marker = null;
      }
      if (ring) {
        map.removeLayer(ring);
        ring = null;
      }
    },
  };
}
