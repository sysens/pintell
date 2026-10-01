import { describe, expect, it } from 'vitest';

import { arcPoints, fromLatLon, isVisible, toView, unpackDots, viewTerms } from './geometry';

function project(lat: number, lon: number, view: { lon: number; tilt: number }): Float32Array {
  const out = new Float32Array(3);
  const point = fromLatLon(lat, lon);
  toView(point.x, point.y, point.z, viewTerms(view), out, 0);
  return out;
}

describe('toView', () => {
  it('puts the facing longitude at the centre of the disc', () => {
    const [x, y, depth] = project(0, 64, { lon: (64 * Math.PI) / 180, tilt: 0 });
    expect(x).toBeCloseTo(0, 5);
    expect(y).toBeCloseTo(0, 5);
    expect(depth).toBeCloseTo(1, 5);
  });

  it('turns the far side away from the viewer', () => {
    const [, , depth] = project(0, -116, { lon: (64 * Math.PI) / 180, tilt: 0 });
    expect(depth).toBeCloseTo(-1, 5);
  });

  it('leans the north pole towards the viewer when tilted', () => {
    const [, y, depth] = project(90, 0, { lon: 0, tilt: 0.42 });
    expect(depth).toBeGreaterThan(0);
    expect(y).toBeCloseTo(Math.cos(0.42), 5);
  });
});

describe('isVisible', () => {
  it('hides a surface point behind the globe but shows one lifted past the silhouette', () => {
    expect(isVisible(0.2, 0.1, -0.5)).toBe(false);
    expect(isVisible(1.05, 0.1, -0.2)).toBe(true);
    expect(isVisible(0.2, 0.1, 0.4)).toBe(true);
  });
});

describe('arcPoints', () => {
  it('starts and ends on the surface and bows above it in between', () => {
    const points = arcPoints(fromLatLon(38.9, -77.04), fromLatLon(41.3, 69.24), 64);
    const radius = (index: number): number =>
      Math.hypot(points[index * 3] ?? 0, points[index * 3 + 1] ?? 0, points[index * 3 + 2] ?? 0);
    expect(points).toHaveLength(65 * 3);
    expect(radius(0)).toBeCloseTo(1, 5);
    expect(radius(64)).toBeCloseTo(1, 5);
    expect(radius(32)).toBeGreaterThan(1.1);
  });
});

describe('unpackDots', () => {
  it('reads packed tenths of a degree into unit vectors', () => {
    const vectors = unpackDots([0, 0, 900, 0]);
    expect(Array.from(vectors.slice(0, 3))).toEqual([0, 0, 1]);
    expect(vectors[4]).toBeCloseTo(1, 5);
  });
});
