import { type ImageFormat, probeImage } from './image-header.js';
import { svgLogo } from './svg-logo.js';

const SUFFIXES: Readonly<Record<ImageFormat, string>> = {
  jpeg: '.jpg',
  png: '.png',
  webp: '.webp',
};
const GIF_SIGNATURES = new Set(['GIF87a', 'GIF89a']);

/** A bank logo as it is stored and served. */
export interface LogoImage {
  readonly contentType: string;
  readonly suffix: string;
  readonly bytes: Uint8Array;
}

export type LogoRejection =
  | 'empty'
  | 'too_large'
  | 'not_an_image'
  | 'svg_without_drawing'
  | 'svg_without_size'
  | 'backdrop_needs_svg';

export type LogoCheck =
  | { readonly ok: true; readonly logo: LogoImage }
  | { readonly ok: false; readonly reason: LogoRejection };

export interface LogoRules {
  readonly maxBytes: number;
  /** The colour the bank shows a white mark on, composed behind an SVG; null for none. */
  readonly backdrop: string | null;
}

/** A GIF's signature and a non-empty logical screen, the one raster type `probeImage` leaves out. */
function isGif(bytes: Uint8Array): boolean {
  const signature = String.fromCharCode(...bytes.subarray(0, 6));
  const width = (bytes[6] ?? 0) + (bytes[7] ?? 0) * 256;
  const height = (bytes[8] ?? 0) + (bytes[9] ?? 0) * 256;
  return GIF_SIGNATURES.has(signature) && width > 0 && height > 0;
}

function rasterType(bytes: Uint8Array): Omit<LogoImage, 'bytes'> | null {
  const probe = probeImage(bytes);
  if (probe.status === 'image') {
    return { contentType: probe.header.contentType, suffix: SUFFIXES[probe.header.format] };
  }
  return isGif(bytes) ? { contentType: 'image/gif', suffix: '.gif' } : null;
}

/**
 * Whether bytes a bank serves as its logo may be stored and shown, decided by
 * the bytes and never by the type they were served with. JPEG, PNG, WebP and
 * GIF are kept as they came; an SVG only as `svgLogo` rewrites it.
 */
export function acceptLogo(bytes: Uint8Array, rules: LogoRules): LogoCheck {
  if (bytes.byteLength === 0) {
    return { ok: false, reason: 'empty' };
  }
  if (bytes.byteLength > rules.maxBytes) {
    return { ok: false, reason: 'too_large' };
  }
  const raster = rasterType(bytes);
  if (raster !== null) {
    return rules.backdrop === null
      ? { ok: true, logo: { ...raster, bytes } }
      : { ok: false, reason: 'backdrop_needs_svg' };
  }
  const svg = svgLogo(new TextDecoder().decode(bytes), rules.backdrop);
  if (!svg.ok) {
    return svg;
  }
  return {
    ok: true,
    logo: {
      contentType: 'image/svg+xml',
      suffix: '.svg',
      bytes: new TextEncoder().encode(svg.svg),
    },
  };
}
