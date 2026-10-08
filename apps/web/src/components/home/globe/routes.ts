import { type Vec3, arcPoints, fromLatLon } from './geometry';

/**
 * Which on-globe caption a hub carries, if any; the text comes from the page's
 * locale. Only the focus region is named: the financing arcs come from the
 * development banks in general, not from three of them.
 */
export type HubLabel = 'home';

interface HubSpec {
  readonly lat: number;
  readonly lon: number;
  readonly label?: HubLabel;
}

/** The banks' headquarters and the focus region's capitals. */
const HUBS = {
  washington: { lat: 38.9, lon: -77.04 },
  manila: { lat: 14.58, lon: 121.06 },
  london: { lat: 51.51, lon: -0.09 },
  tashkent: { lat: 41.3, lon: 69.24, label: 'home' },
  almaty: { lat: 43.24, lon: 76.89 },
  astana: { lat: 51.17, lon: 71.43 },
  bishkek: { lat: 42.87, lon: 74.59 },
  dushanbe: { lat: 38.56, lon: 68.79 },
  baku: { lat: 40.41, lon: 49.87 },
  yerevan: { lat: 40.18, lon: 44.51 },
  chisinau: { lat: 47.01, lon: 28.86 },
} as const satisfies Record<string, HubSpec>;

type HubId = keyof typeof HUBS;

/** Financing flowing from the banks' hubs to the region: the arcs drawn on the globe. */
const ROUTES: readonly (readonly [HubId, HubId])[] = [
  ['washington', 'tashkent'],
  ['washington', 'baku'],
  ['washington', 'astana'],
  ['manila', 'tashkent'],
  ['manila', 'bishkek'],
  ['manila', 'dushanbe'],
  ['manila', 'almaty'],
  ['london', 'tashkent'],
  ['london', 'yerevan'],
  ['london', 'chisinau'],
  ['london', 'almaty'],
];

/** Points per arc; enough for a smooth bow at hero size. */
const ARC_SAMPLES = 64;

export interface Hub {
  readonly position: Vec3;
  readonly label: HubLabel | null;
}

export interface Route {
  /** Model-space points, flattened x, y, z. */
  readonly points: Float32Array;
  /** 0–1: where in the shared cycle this arc's pulse starts, so pulses never march in step. */
  readonly phase: number;
}

export function buildHubs(): readonly Hub[] {
  return Object.values(HUBS).map((hub: HubSpec) => ({
    position: fromLatLon(hub.lat, hub.lon),
    label: hub.label ?? null,
  }));
}

export function buildRoutes(): readonly Route[] {
  return ROUTES.map(([from, to], index) => ({
    points: arcPoints(
      fromLatLon(HUBS[from].lat, HUBS[from].lon),
      fromLatLon(HUBS[to].lat, HUBS[to].lon),
      ARC_SAMPLES,
    ),
    phase: (index * 0.382) % 1,
  }));
}
