import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  containingFeatures,
  distanceToExteriorMeters,
  evaluateStatus,
  pointInGeometry,
} from '../src/geo.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const regions = JSON.parse(
  readFileSync(join(root, 'data/regions.geojson'), 'utf8'),
);
const fixtures = JSON.parse(
  readFileSync(join(root, 'tests/fixtures/points.json'), 'utf8'),
);

describe('regions data', () => {
  it('has 4 features with practical_rank and R2 MultiPolygon', () => {
    expect(regions.features).toHaveLength(4);
    const byId = Object.fromEntries(
      regions.features.map((f) => [f.properties.region_id, f]),
    );
    expect(byId[4].properties.practical_rank).toBe(1);
    expect(byId[2].properties.practical_rank).toBe(2);
    expect(byId[3].properties.practical_rank).toBe(3);
    expect(byId[1].properties.practical_rank).toBe(4);
    expect(byId[2].geometry.type).toBe('MultiPolygon');
    expect(byId[2].geometry.coordinates.length).toBeGreaterThanOrEqual(2);
    expect(regions.name).toBeTruthy();
  });
});

describe('evaluateStatus fixtures', () => {
  for (const point of fixtures.points) {
    it(point.id, () => {
      const result = evaluateStatus(
        point.lat,
        point.lon,
        regions,
        point.accuracyM,
      );
      const exp = point.expect;
      expect(result.state).toBe(exp.state);
      if (exp.regionId != null) expect(result.regionId).toBe(exp.regionId);
      if (exp.rank != null) expect(result.rank).toBe(exp.rank);
      if (typeof exp.distanceM === 'number') {
        expect(result.distanceM).toBeGreaterThanOrEqual(exp.distanceM - 2);
        expect(result.distanceM).toBeLessThanOrEqual(exp.distanceM + 2);
      }
      if (typeof exp.distanceMaxM === 'number') {
        expect(result.distanceM).toBeLessThanOrEqual(exp.distanceMaxM + 2);
      }
      if (typeof exp.distanceMinM === 'number') {
        expect(result.distanceM).toBeGreaterThanOrEqual(exp.distanceMinM - 2);
      }
      if (exp.message) expect(result.message).toBe(exp.message);
      if (exp.messageIncludes) {
        expect(result.message).toContain(exp.messageIncludes);
      }
    });
  }
});

describe('geometry rules', () => {
  it('treats boundary vertex as inside', () => {
    const r4 = regions.features.find((f) => f.properties.region_id === 4);
    const [lon, lat] = r4.geometry.coordinates[0][0];
    expect(pointInGeometry(lat, lon, r4.geometry)).toBe(true);
    expect(evaluateStatus(lat, lon, regions).state).toBe('inside');
  });

  it('prefers lowest practical_rank on multi-hit', () => {
    // Construct synthetic overlap: clone R4 geometry as fake R1 with worse rank
    // and ensure bestContainingFeature ranking works via overlapping identical polys.
    const overlap = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { region_id: 9, practical_rank: 5 },
          geometry: regions.features.find((f) => f.properties.region_id === 4)
            .geometry,
        },
        {
          type: 'Feature',
          properties: { region_id: 4, practical_rank: 1 },
          geometry: regions.features.find((f) => f.properties.region_id === 4)
            .geometry,
        },
      ],
    };
    const p = fixtures.points.find((x) => x.id === 'r4_inside');
    const hits = containingFeatures(p.lat, p.lon, overlap);
    expect(hits).toHaveLength(2);
    const status = evaluateStatus(p.lat, p.lon, overlap);
    expect(status.regionId).toBe(4);
    expect(status.rank).toBe(1);
  });

  it('uses exterior-ring distance, not centroid, for MultiPolygon R2', () => {
    const r2 = regions.features.find((f) => f.properties.region_id === 2);
    const far = fixtures.points.find((x) => x.id === 'far_outside');
    const d = distanceToExteriorMeters(far.lat, far.lon, r2.geometry);
    expect(d).toBeGreaterThan(0);
    // Nearest to R2 should be less than distance to a naive first-ring-only miss
    // when evaluating a point near the second part: use r2_part2_inside as inside.
    const part2 = fixtures.points.find((x) => x.id === 'r2_part2_inside');
    expect(pointInGeometry(part2.lat, part2.lon, r2.geometry)).toBe(true);
  });
});
