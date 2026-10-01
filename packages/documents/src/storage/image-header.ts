export type ImageFormat = 'jpeg' | 'png' | 'webp';

export const IMAGE_CONTENT_TYPES: Readonly<Record<ImageFormat, string>> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

export interface ImageHeader {
  readonly format: ImageFormat;
  readonly contentType: string;
  readonly width: number;
  readonly height: number;
}

/**
 * `image`: the signature and the header holding the dimensions were read.
 * `incomplete`: consistent so far, but the dimensions lie beyond these bytes.
 * `invalid`: not a JPEG, PNG or WebP, or a header no decoder would accept.
 */
export type ImageProbe =
  | { readonly status: 'image'; readonly header: ImageHeader }
  | { readonly status: 'incomplete' }
  | { readonly status: 'invalid' };

const INCOMPLETE: ImageProbe = { status: 'incomplete' };
const INVALID: ImageProbe = { status: 'invalid' };

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function startsWith(bytes: Uint8Array, prefix: readonly number[], at = 0): boolean | null {
  for (const [index, value] of prefix.entries()) {
    const byte = bytes[at + index];
    if (byte === undefined) {
      return null;
    }
    if (byte !== value) {
      return false;
    }
  }
  return true;
}

function ascii(bytes: Uint8Array, at: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(at, at + length));
}

function image(format: ImageFormat, width: number, height: number): ImageProbe {
  if (width < 1 || height < 1) {
    return INVALID;
  }
  return {
    status: 'image',
    header: { format, contentType: IMAGE_CONTENT_TYPES[format], width, height },
  };
}

/** PNG: the signature, then IHDR as the first chunk (width, height as big-endian u32). */
function png(bytes: Uint8Array): ImageProbe {
  if (bytes.length < 24) {
    return INCOMPLETE;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(8) !== 13 || ascii(bytes, 12, 4) !== 'IHDR') {
    return INVALID;
  }
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  // The format caps both at 2^31 - 1.
  return width > 0x7fffffff || height > 0x7fffffff ? INVALID : image('png', width, height);
}

/** Start-of-frame markers (C0–CF except DHT C4, JPG C8 and DAC CC) carry the dimensions. */
function isStartOfFrame(marker: number): boolean {
  return marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
}

/**
 * JPEG: walks the marker segments after SOI to the first start-of-frame,
 * whose payload is precision, height, width (big-endian u16). EXIF, ICC and
 * XMP segments come first and can be long, hence `incomplete`.
 */
function jpeg(bytes: Uint8Array): ImageProbe {
  let at = 2;
  for (;;) {
    while (bytes[at] === 0xff && bytes[at + 1] === 0xff) {
      at += 1;
    }
    const prefix = bytes[at];
    const marker = bytes[at + 1];
    if (prefix === undefined || marker === undefined) {
      return INCOMPLETE;
    }
    if (prefix !== 0xff) {
      return INVALID;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      at += 2;
      continue;
    }
    // Image data (SOS) or the end (EOI) before any frame header: nothing decodable.
    if (marker === 0xd9 || marker === 0xda || marker === 0xd8) {
      return INVALID;
    }
    const high = bytes[at + 2];
    const low = bytes[at + 3];
    if (high === undefined || low === undefined) {
      return INCOMPLETE;
    }
    const length = (high << 8) | low;
    if (length < 2) {
      return INVALID;
    }
    if (isStartOfFrame(marker)) {
      if (length < 8) {
        return INVALID;
      }
      const frame = bytes.subarray(at + 4, at + 9);
      if (frame.length < 5) {
        return INCOMPLETE;
      }
      const [, heightHigh = 0, heightLow = 0, widthHigh = 0, widthLow = 0] = frame;
      return image('jpeg', (widthHigh << 8) | widthLow, (heightHigh << 8) | heightLow);
    }
    at += 2 + length;
  }
}

/**
 * WebP: a RIFF container whose first chunk is `VP8 ` (lossy: 14-bit sizes
 * after the key-frame start code), `VP8L` (lossless: 14-bit sizes minus one
 * after the 0x2f signature) or `VP8X` (extended: 24-bit canvas sizes minus one).
 */
function webp(bytes: Uint8Array): ImageProbe {
  const chunk = ascii(bytes, 12, 4);
  if (bytes.length < (chunk === 'VP8L' ? 25 : 30)) {
    return INCOMPLETE;
  }
  const byte = (offset: number): number => bytes[offset] ?? 0;
  switch (chunk) {
    case 'VP8 ': {
      const keyFrame = (byte(20) & 0x01) === 0;
      if (!keyFrame || startsWith(bytes, [0x9d, 0x01, 0x2a], 23) !== true) {
        return INVALID;
      }
      const width = (byte(26) | (byte(27) << 8)) & 0x3fff;
      const height = (byte(28) | (byte(29) << 8)) & 0x3fff;
      return image('webp', width, height);
    }
    case 'VP8L': {
      if (byte(20) !== 0x2f) {
        return INVALID;
      }
      const bits = byte(21) | (byte(22) << 8) | (byte(23) << 16) | (byte(24) << 24);
      return image('webp', (bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1);
    }
    case 'VP8X': {
      const width = (byte(24) | (byte(25) << 8) | (byte(26) << 16)) + 1;
      const height = (byte(27) | (byte(28) << 8) | (byte(29) << 16)) + 1;
      return image('webp', width, height);
    }
    default:
      return INVALID;
  }
}

/**
 * Identifies a JPEG, PNG or WebP by its magic bytes and reads its dimensions
 * from the header, without decoding pixels or any native dependency. Feed it
 * a growing prefix of the file until it stops answering `incomplete`.
 */
export function probeImage(bytes: Uint8Array): ImageProbe {
  const isPng = startsWith(bytes, PNG_SIGNATURE);
  if (isPng !== false) {
    return isPng === null ? INCOMPLETE : png(bytes);
  }
  const isJpeg = startsWith(bytes, [0xff, 0xd8, 0xff]);
  if (isJpeg !== false) {
    return isJpeg === null ? INCOMPLETE : jpeg(bytes);
  }
  const riff = startsWith(bytes, [0x52, 0x49, 0x46, 0x46]);
  const tag = startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8);
  if (riff === false || tag === false) {
    return INVALID;
  }
  return riff === null || tag === null ? INCOMPLETE : webp(bytes);
}
