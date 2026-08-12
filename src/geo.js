/** @typedef {{ type: string, coordinates: any }} Geometry */
/** @typedef {{ type: string, geometry: Geometry, properties: { region_id: number, practical_rank: number, meaning?: string } }} Feature */
/** @typedef {{ type: string, features: Feature[] }} FeatureCollection */
/** @typedef {{ state: 'inside'|'uncertain'|'outside', regionId: number, rank: number, distanceM: number, message: string }} StatusResult */

const METERS_PER_DEG_LAT = 111_320;

/**
 * @param {number} lat
 * @returns {number}
 */
export function metersPerDegLon(lat) {
  return METERS_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180);
}

/**
 * Equirectangular distance in meters (integer).
 * @param {number} lat1
 * @param {number} lon1
 * @param {number} lat2
 * @param {number} lon2
 */
export function distanceMeters(lat1, lon1, lat2, lon2) {
  const midLat = (lat1 + lat2) / 2;
  const dx = (lon2 - lon1) * metersPerDegLon(midLat);
  const dy = (lat2 - lat1) * METERS_PER_DEG_LAT;
  return Math.round(Math.hypot(dx, dy));
}

/**
 * Point-to-segment distance in meters (equirectangular).
 * @param {number} lat
 * @param {number} lon
 * @param {[number, number]} a [lon, lat]
 * @param {[number, number]} b [lon, lat]
 */
export function pointToSegmentMeters(lat, lon, a, b) {
  const mLon = metersPerDegLon(lat);
  const ax = (a[0] - lon) * mLon;
  const ay = (a[1] - lat) * METERS_PER_DEG_LAT;
  const bx = (b[0] - lon) * mLon;
  const by = (b[1] - lat) * METERS_PER_DEG_LAT;
  const abx = bx - ax;
  const aby = by - ay;
  const ab2 = abx * abx + aby * aby;
  if (ab2 === 0) return Math.round(Math.hypot(ax, ay));
  // Project origin (point) onto segment in local meters; point is at (0,0)
  let t = (-ax * abx + -ay * aby) / ab2;
  t = Math.max(0, Math.min(1, t));
  const px = ax + t * abx;
  const py = ay + t * aby;
  return Math.round(Math.hypot(px, py));
}

/**
 * Ray-casting PIP; boundary counts as inside (on-edge or vertex).
 * Ring is GeoJSON [lon, lat][].
 * @param {number} lat
 * @param {number} lon
 * @param {[number, number][]} ring
 */
export function pointInRing(lat, lon, ring) {
  if (!ring || ring.length < 3) return false;

  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [lonI, latI] = ring[i];
    const [lonJ, latJ] = ring[j];
    if (pointOnSegment(lat, lon, [lonJ, latJ], [lonI, latI])) return true;
  }

  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    // Horizontal edges are skipped by the yi>lat !== yj>lat test.
    if (yi > lat !== yj > lat) {
      const xIntersect = ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
      if (lon < xIntersect) inside = !inside;
    }
  }
  return inside;
}

/**
 * @param {number} lat
 * @param {number} lon
 * @param {[number, number]} a
 * @param {[number, number]} b
 */
function pointOnSegment(lat, lon, a, b) {
  const [lonA, latA] = a;
  const [lonB, latB] = b;
  const len2 =
    (lonB - lonA) * (lonB - lonA) + (latB - latA) * (latB - latA);
  // Closed GeoJSON rings repeat the first vertex; skip that degenerate edge.
  if (len2 === 0) {
    return lat === latA && lon === lonA;
  }
  const cross =
    (lon - lonA) * (latB - latA) - (lat - latA) * (lonB - lonA);
  // ~1e-12 deg; treat as on-line
  if (Math.abs(cross) > 1e-12) return false;
  const dot =
    (lon - lonA) * (lonB - lonA) + (lat - latA) * (latB - latA);
  if (dot < 0 || dot > len2) return false;
  return true;
}

/**
 * @param {number} lat
 * @param {number} lon
 * @param {[number, number][][]} polygonCoords GeoJSON Polygon coordinates
 */
export function pointInPolygon(lat, lon, polygonCoords) {
  if (!polygonCoords?.length) return false;
  if (!pointInRing(lat, lon, polygonCoords[0])) return false;
  for (let i = 1; i < polygonCoords.length; i++) {
    if (pointInRing(lat, lon, polygonCoords[i])) return false;
  }
  return true;
}

/**
 * @param {number} lat
 * @param {number} lon
 * @param {Geometry} geometry
 */
export function pointInGeometry(lat, lon, geometry) {
  if (geometry.type === 'Polygon') {
    return pointInPolygon(lat, lon, geometry.coordinates);
  }
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates.some((poly) => pointInPolygon(lat, lon, poly));
  }
  return false;
}

/**
 * Min distance to exterior rings only (holes ignored for nearest).
 * @param {number} lat
 * @param {number} lon
 * @param {Geometry} geometry
 */
export function distanceToExteriorMeters(lat, lon, geometry) {
  /** @type {[number, number][][]} */
  const exteriors = [];
  if (geometry.type === 'Polygon') {
    exteriors.push(geometry.coordinates[0]);
  } else if (geometry.type === 'MultiPolygon') {
    for (const poly of geometry.coordinates) exteriors.push(poly[0]);
  }

  let min = Infinity;
  for (const ring of exteriors) {
    for (let i = 0; i < ring.length - 1; i++) {
      const d = pointToSegmentMeters(lat, lon, ring[i], ring[i + 1]);
      if (d < min) min = d;
    }
    // closed ring: last→first if not duplicated
    if (ring.length >= 2) {
      const first = ring[0];
      const last = ring[ring.length - 1];
      if (first[0] !== last[0] || first[1] !== last[1]) {
        const d = pointToSegmentMeters(lat, lon, last, first);
        if (d < min) min = d;
      }
    }
  }
  return min === Infinity ? 0 : min;
}

/**
 * Containing features; boundary = inside.
 * @param {number} lat
 * @param {number} lon
 * @param {FeatureCollection} collection
 * @returns {Feature[]}
 */
export function containingFeatures(lat, lon, collection) {
  return collection.features.filter((f) =>
    pointInGeometry(lat, lon, f.geometry),
  );
}

/**
 * Best containing feature by lowest practical_rank.
 * @param {number} lat
 * @param {number} lon
 * @param {FeatureCollection} collection
 * @returns {Feature | null}
 */
export function bestContainingFeature(lat, lon, collection) {
  const hits = containingFeatures(lat, lon, collection);
  if (!hits.length) return null;
  hits.sort(
    (a, b) =>
      a.properties.practical_rank - b.properties.practical_rank ||
      a.properties.region_id - b.properties.region_id,
  );
  return hits[0];
}

/**
 * Nearest feature by exterior-ring distance (not centroid).
 * @param {number} lat
 * @param {number} lon
 * @param {FeatureCollection} collection
 * @returns {{ feature: Feature, distanceM: number } | null}
 */
export function nearestFeature(lat, lon, collection) {
  let best = null;
  for (const feature of collection.features) {
    const distanceM = distanceToExteriorMeters(lat, lon, feature.geometry);
    if (
      !best ||
      distanceM < best.distanceM ||
      (distanceM === best.distanceM &&
        feature.properties.practical_rank <
          best.feature.properties.practical_rank)
    ) {
      best = { feature, distanceM };
    }
  }
  return best;
}

/**
 * @param {number} lat
 * @param {number} lon
 * @param {FeatureCollection} collection
 * @param {number} [accuracyM]
 * @returns {StatusResult}
 */
export function evaluateStatus(lat, lon, collection, accuracyM) {
  const inside = bestContainingFeature(lat, lon, collection);
  if (inside) {
    const id = inside.properties.region_id;
    return {
      state: 'inside',
      regionId: id,
      rank: inside.properties.practical_rank,
      distanceM: 0,
      message: `In recommended area R${id}`,
    };
  }

  const nearest = nearestFeature(lat, lon, collection);
  if (!nearest) {
    return {
      state: 'outside',
      regionId: 0,
      rank: 0,
      distanceM: 0,
      message: 'Outside — no regions loaded',
    };
  }

  const id = nearest.feature.properties.region_id;
  const rank = nearest.feature.properties.practical_rank;
  const distanceM = nearest.distanceM;
  const hasAccuracy =
    typeof accuracyM === 'number' && Number.isFinite(accuracyM);

  if (hasAccuracy && distanceM <= accuracyM) {
    return {
      state: 'uncertain',
      regionId: id,
      rank,
      distanceM,
      message: `Likely near R${id} (~${distanceM} m)`,
    };
  }

  return {
    state: 'outside',
    regionId: id,
    rank,
    distanceM,
    message: `Outside — nearest R${id} (~${distanceM} m)`,
  };
}
