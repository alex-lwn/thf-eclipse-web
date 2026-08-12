/**
 * Location provider resolution for the Tempelhof eclipse page.
 *
 * Priority:
 * 1. ?mock=1 (+ optional lat/lon) → mock provider, never browser GPS
 * 2. valid lat/lon query → one-shot query coords
 * 3. else browser watchPosition
 * Bad query / GPS deny → error (no silent GPS after bad query).
 */

/** @typedef {{ lat: number, lon: number, accuracyM?: number, label?: string }} Fix */
/** @typedef {{ kind: 'mock'|'query'|'geo', start: (onFix: (fix: Fix)=>void, onError: (msg: string)=>void) => () => void }} Provider */

export const FIXTURE_R4_INSIDE = {
  id: 'r4_inside',
  lat: 52.4716583596559,
  lon: 13.418758970921113,
  accuracyM: 5,
};

/**
 * @param {string|URLSearchParams|null|undefined} search
 * @returns {URLSearchParams}
 */
export function parseSearch(search) {
  if (search instanceof URLSearchParams) return search;
  if (typeof search === 'string') {
    return new URLSearchParams(
      search.startsWith('?') ? search.slice(1) : search,
    );
  }
  if (typeof location !== 'undefined') {
    return new URLSearchParams(location.search);
  }
  return new URLSearchParams();
}

/**
 * @param {string|null|undefined} raw
 * @returns {number|null}
 */
export function parseCoord(raw) {
  if (raw == null || raw === '') return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return n;
}

/**
 * @param {number|null} lat
 * @param {number|null} lon
 */
export function isValidLatLon(lat, lon) {
  return (
    lat != null &&
    lon != null &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

/**
 * @param {URLSearchParams} params
 * @returns {{ mock: boolean, lat: number|null, lon: number|null, hasLat: boolean, hasLon: boolean, latRaw: string|null, lonRaw: string|null }}
 */
export function readQueryFlags(params) {
  const mock = params.has('mock') && params.get('mock') !== '0';
  const latRaw = params.get('lat');
  const lonRaw = params.get('lon');
  const hasLat = params.has('lat');
  const hasLon = params.has('lon');
  return {
    mock,
    lat: parseCoord(latRaw),
    lon: parseCoord(lonRaw),
    hasLat,
    hasLon,
    latRaw,
    lonRaw,
  };
}

/**
 * @param {Fix} fix
 * @param {(fix: Fix)=>void} onFix
 */
function emitOnce(fix, onFix) {
  onFix(fix);
  return () => {};
}

/**
 * @param {URLSearchParams} params
 * @param {{ geolocation?: Geolocation, fixture?: Fix }} [opts]
 * @returns {Provider}
 */
export function createLocationProvider(params, opts = {}) {
  const flags = readQueryFlags(params);
  const geo = opts.geolocation ?? (typeof navigator !== 'undefined' ? navigator.geolocation : undefined);
  const fixture = opts.fixture ?? FIXTURE_R4_INSIDE;

  if (flags.mock) {
    if (flags.hasLat || flags.hasLon) {
      if (!isValidLatLon(flags.lat, flags.lon)) {
        return {
          kind: 'mock',
          start(_onFix, onError) {
            onError('Location unavailable');
            return () => {};
          },
        };
      }
      return {
        kind: 'mock',
        start(onFix) {
          return emitOnce(
            {
              lat: /** @type {number} */ (flags.lat),
              lon: /** @type {number} */ (flags.lon),
              accuracyM: 5,
              label: 'mock',
            },
            onFix,
          );
        },
      };
    }
    return {
      kind: 'mock',
      start(onFix) {
        return emitOnce(
          {
            lat: fixture.lat,
            lon: fixture.lon,
            accuracyM: fixture.accuracyM ?? 5,
            label: fixture.id ?? 'mock',
          },
          onFix,
        );
      },
    };
  }

  if (flags.hasLat || flags.hasLon) {
    if (!isValidLatLon(flags.lat, flags.lon)) {
      return {
        kind: 'query',
        start(_onFix, onError) {
          onError('Location unavailable');
          return () => {};
        },
      };
    }
    return {
      kind: 'query',
      start(onFix) {
        return emitOnce(
          {
            lat: /** @type {number} */ (flags.lat),
            lon: /** @type {number} */ (flags.lon),
            accuracyM: undefined,
            label: 'query',
          },
          onFix,
        );
      },
    };
  }

  return {
    kind: 'geo',
    start(onFix, onError) {
      if (!geo || typeof geo.watchPosition !== 'function') {
        onError('Location unavailable');
        return () => {};
      }
      const watchId = geo.watchPosition(
        (pos) => {
          onFix({
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
            accuracyM:
              typeof pos.coords.accuracy === 'number'
                ? pos.coords.accuracy
                : undefined,
            label: 'gps',
          });
        },
        () => onError('Location unavailable'),
        { enableHighAccuracy: true, maximumAge: 5_000, timeout: 15_000 },
      );
      return () => {
        try {
          geo.clearWatch(watchId);
        } catch {
          /* ignore */
        }
      };
    },
  };
}
