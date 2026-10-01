import { describe, expect, it } from 'vitest';

import { probeImage } from './image-header.js';

const u16 = (value: number) => [(value >> 8) & 0xff, value & 0xff];
const u32 = (value: number) => [...u16(Math.floor(value / 0x10000)), ...u16(value & 0xffff)];
const le16 = (value: number) => [value & 0xff, (value >> 8) & 0xff];
const le24 = (value: number) => [value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff];
const text = (value: string) => [...Buffer.from(value, 'latin1')];
const bytes = (...parts: number[][]) => Uint8Array.from(parts.flat());

function png(width: number, height: number): Uint8Array {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  return bytes(signature, u32(13), text('IHDR'), u32(width), u32(height), [8, 6, 0, 0, 0]);
}

function segment(marker: number, payload: number[]): number[] {
  return [0xff, marker, ...u16(payload.length + 2), ...payload];
}

function jpeg(width: number, height: number, options: { exifBytes?: number; sof?: number } = {}) {
  const app0 = segment(0xe0, [...text('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0]);
  const exif = segment(0xe1, [
    ...text('Exif\0\0'),
    ...Array<number>(options.exifBytes ?? 0).fill(0),
  ]);
  const table = segment(0xc4, [0, ...Array<number>(16).fill(0)]);
  const frame = segment(options.sof ?? 0xc0, [8, ...u16(height), ...u16(width), 3, 1, 0x22, 0]);
  return bytes([0xff, 0xd8], app0, exif, table, frame, segment(0xda, [1, 1, 0, 0, 63, 0]));
}

function webp(chunk: string, payload: number[]): Uint8Array {
  return bytes(
    text('RIFF'),
    le16(100),
    [0, 0],
    text('WEBP'),
    text(chunk),
    le16(20),
    [0, 0],
    payload,
  );
}

describe('probeImage', () => {
  it('reads PNG dimensions from IHDR', () => {
    expect(probeImage(png(640, 480))).toEqual({
      status: 'image',
      header: { format: 'png', contentType: 'image/png', width: 640, height: 480 },
    });
  });

  it('walks JPEG segments past EXIF and Huffman tables to the frame header', () => {
    expect(probeImage(jpeg(1200, 900, { exifBytes: 5000 }))).toMatchObject({
      status: 'image',
      header: { format: 'jpeg', contentType: 'image/jpeg', width: 1200, height: 900 },
    });
    expect(probeImage(jpeg(800, 600, { sof: 0xc2 }))).toMatchObject({
      header: { width: 800, height: 600 },
    });
  });

  it('reads the three WebP bitstreams', () => {
    const lossy = webp('VP8 ', [0x10, 0x02, 0x00, 0x9d, 0x01, 0x2a, ...le16(320), ...le16(240)]);
    expect(probeImage(lossy)).toMatchObject({
      header: { format: 'webp', contentType: 'image/webp', width: 320, height: 240 },
    });
    const widthMinusOne = 99;
    const heightMinusOne = 49;
    const bits = widthMinusOne | (heightMinusOne << 14);
    const lossless = webp('VP8L', [0x2f, bits & 0xff, (bits >> 8) & 0xff, (bits >> 16) & 0xff, 0]);
    expect(probeImage(lossless)).toMatchObject({ header: { width: 100, height: 50 } });
    const extended = webp('VP8X', [0x10, 0, 0, 0, ...le24(2999), ...le24(1999)]);
    expect(probeImage(extended)).toMatchObject({ header: { width: 3000, height: 2000 } });
  });

  it('asks for more bytes while the header is still ahead', () => {
    const whole = jpeg(1200, 900, { exifBytes: 5000 });
    expect(probeImage(whole.subarray(0, 1024))).toEqual({ status: 'incomplete' });
    expect(probeImage(png(1, 1).subarray(0, 12))).toEqual({ status: 'incomplete' });
    expect(probeImage(new Uint8Array())).toEqual({ status: 'incomplete' });
    expect(probeImage(Uint8Array.from([0x52, 0x49]))).toEqual({ status: 'incomplete' });
  });

  it('refuses anything that is not a decodable JPEG, PNG or WebP', () => {
    const refused = [
      bytes(text('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>')),
      bytes(text('<!doctype html><script>alert(1)</script>')),
      bytes(text('GIF89a'), [1, 0, 1, 0, 0, 0, 0]),
      bytes(text('%PDF-1.7 ...............')),
      webp('VP8 ', [0x11, 0x02, 0x00, 0x9d, 0x01, 0x2a, 0, 0, 0, 0]),
      webp('ALPH', Array<number>(10).fill(0)),
      bytes([0xff, 0xd8, 0xff], [0xda, 0, 2]),
      jpeg(0, 600),
      png(0, 10),
    ];
    for (const candidate of refused) {
      expect(probeImage(candidate)).toEqual({ status: 'invalid' });
    }
  });
});
