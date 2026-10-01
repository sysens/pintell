/**
 * Orthographic globe maths, allocation-free where it runs per frame.
 *
 * Model space: unit sphere, x towards longitude 90°E, y towards the north
 * pole, z towards longitude 0. View space: the sphere turned so `view.lon`
 * faces the viewer and tilted so the north pole leans `view.tilt` towards
 * them; z is then the depth (1 at the centre, 0 on the limb, negative behind).
 */

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface View {
  /** Longitude facing the viewer, radians. */
  readonly lon: number;
  /** Positive leans the north pole towards the viewer, radians. */
  readonly tilt: number;
}

/** The four trigonometric terms of a view, computed once per frame. */
export interface ViewTerms {
  readonly sinLon: number;
  readonly cosLon: number;
  readonly sinTilt: number;
  readonly cosTilt: number;
}

const DEG = Math.PI / 180;

export function fromLatLon(lat: number, lon: number): Vec3 {
  const phi = lat * DEG;
  const lambda = lon * DEG;
  const ring = Math.cos(phi);
  return { x: ring * Math.sin(lambda), y: Math.sin(phi), z: ring * Math.cos(lambda) };
}

export function viewTerms(view: View): ViewTerms {
  return {
    sinLon: Math.sin(view.lon),
    cosLon: Math.cos(view.lon),
    sinTilt: Math.sin(view.tilt),
    cosTilt: Math.cos(view.tilt),
  };
}

/** Writes the view-space position of (x, y, z) into `out` at `offset` (x, y, depth). */
export function toView(
  x: number,
  y: number,
  z: number,
  terms: ViewTerms,
  out: Float32Array,
  offset: number,
): void {
  const spunX = x * terms.cosLon - z * terms.sinLon;
  const spunZ = z * terms.cosLon + x * terms.sinLon;
  out[offset] = spunX;
  out[offset + 1] = y * terms.cosTilt - spunZ * terms.sinTilt;
  out[offset + 2] = y * terms.sinTilt + spunZ * terms.cosTilt;
}

/**
 * Whether a view-space point at or above the surface is in sight: in front of
 * the sphere, or lifted beyond its silhouette.
 */
export function isVisible(x: number, y: number, depth: number): boolean {
  return depth >= 0 || x * x + y * y >= 1;
}

/**
 * A great-circle arc from `from` to `to`, lifted into a bow: `samples + 1`
 * model-space points flattened as x, y, z. Longer arcs rise higher, as flight
 * paths drawn on a globe conventionally do.
 */
export function arcPoints(from: Vec3, to: Vec3, samples: number): Float32Array {
  const dot = Math.min(1, Math.max(-1, from.x * to.x + from.y * to.y + from.z * to.z));
  const angle = Math.acos(dot);
  const sinAngle = Math.sin(angle);
  const lift = 0.06 + 0.22 * (angle / Math.PI);
  const points = new Float32Array((samples + 1) * 3);
  for (let step = 0; step <= samples; step += 1) {
    const t = step / samples;
    const a = sinAngle < 1e-6 ? 1 - t : Math.sin((1 - t) * angle) / sinAngle;
    const b = sinAngle < 1e-6 ? t : Math.sin(t * angle) / sinAngle;
    const radius = 1 + lift * Math.sin(Math.PI * t);
    points[step * 3] = (a * from.x + b * to.x) * radius;
    points[step * 3 + 1] = (a * from.y + b * to.y) * radius;
    points[step * 3 + 2] = (a * from.z + b * to.z) * radius;
  }
  return points;
}

/** Unit vectors for packed `[lat×10, lon×10, …]` pairs, flattened as x, y, z. */
export function unpackDots(packed: readonly number[]): Float32Array {
  const count = Math.floor(packed.length / 2);
  const vectors = new Float32Array(count * 3);
  for (let index = 0; index < count; index += 1) {
    const point = fromLatLon((packed[index * 2] ?? 0) / 10, (packed[index * 2 + 1] ?? 0) / 10);
    vectors[index * 3] = point.x;
    vectors[index * 3 + 1] = point.y;
    vectors[index * 3 + 2] = point.z;
  }
  return vectors;
}
