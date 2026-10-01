import { describe, expect, it } from 'vitest';

import { acceptLogo, type LogoCheck } from './logo-image.js';
import { sourceLogoKey } from './keys.js';

const RULES = { maxBytes: 4096, backdrop: null };
const encode = (text: string): Uint8Array => new TextEncoder().encode(text);
const svgText = (check: LogoCheck): string =>
  check.ok ? new TextDecoder().decode(check.logo.bytes) : `rejected: ${check.reason}`;

/** A PNG signature and IHDR chunk: all `probeImage` reads. */
const PNG = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 48,
  0, 0, 0, 48, 8, 6, 0, 0, 0,
]);
/** ADB's CMS header mark: GIF89a, 47 × 45. */
const GIF = Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 47, 0, 45, 0, 0x70, 0, 0]);

const MARK = '<path d="M0 0h31v31H0z" fill="white"/>';

describe('acceptLogo', () => {
  it('keeps a PNG or a GIF as it came, typed by its bytes', () => {
    expect(acceptLogo(PNG, RULES)).toMatchObject({
      ok: true,
      logo: { contentType: 'image/png', suffix: '.png' },
    });
    expect(acceptLogo(GIF, RULES)).toMatchObject({
      ok: true,
      logo: { contentType: 'image/gif', suffix: '.gif', bytes: GIF },
    });
  });

  it('refuses an empty answer, an oversized one and a page served as a logo', () => {
    expect(acceptLogo(new Uint8Array(), RULES)).toEqual({ ok: false, reason: 'empty' });
    expect(acceptLogo(new Uint8Array(4097), RULES)).toEqual({ ok: false, reason: 'too_large' });
    expect(acceptLogo(encode('<!doctype html><html><body>Not found</body></html>'), RULES)).toEqual(
      { ok: false, reason: 'not_an_image' },
    );
  });

  it('strips scripts, handlers, embedded documents and outside references from an SVG', () => {
    const hostile = encode(
      `<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY x "boom">]>
      <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
        viewBox="0 0 31 31" onload="alert(1)">
        <script>alert(2)</script>
        <style>@import url(https://evil.example/x.css); .a{fill:url(https://evil.example/p)} .b{fill:url(#g)}</style>
        <foreignObject><div xmlns="http://www.w3.org/1999/xhtml">hi</div></foreignObject>
        <image xlink:href="https://evil.example/track.png"/>
        <a href="javascript:alert(3)">${MARK}</a>
        <use xlink:href="https://evil.example/sprite.svg#m"/>
        <use xlink:href="#m" onclick="alert(4)"/>
      </svg>`,
    );
    const svg = svgText(acceptLogo(hostile, RULES));
    expect(svg).toMatch(/^<svg /u);
    for (const gone of [
      'script',
      'onload',
      'onclick',
      'foreignObject',
      '<image',
      '<a ',
      'evil',
      'ENTITY',
      'alert',
    ]) {
      expect(svg).not.toContain(gone);
    }
    expect(svg).toContain(MARK);
    expect(svg).toContain('url(#g)');
    expect(svg).toContain('xlink:href="#m"');
  });

  it('composes the bank’s backdrop behind a white mark, centred with a margin', () => {
    const mark = encode(
      `<svg width="31" height="31" viewBox="0 0 31 31" fill="none">${MARK}</svg>`,
    );
    const svg = svgText(acceptLogo(mark, { ...RULES, backdrop: '#082640' }));
    expect(svg).toContain('viewBox="-3.875 -3.875 38.75 38.75"');
    expect(svg).toContain(
      '<rect x="-3.875" y="-3.875" width="38.75" height="38.75" fill="#082640"/>' + MARK,
    );
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
  });

  it('cannot compose a backdrop behind a raster, and refuses an SVG with nothing drawn', () => {
    expect(acceptLogo(PNG, { ...RULES, backdrop: '#082640' })).toEqual({
      ok: false,
      reason: 'backdrop_needs_svg',
    });
    expect(acceptLogo(encode('<svg viewBox="0 0 1 1"><script>x</script></svg>'), RULES)).toEqual({
      ok: false,
      reason: 'svg_without_drawing',
    });
  });
});

describe('sourceLogoKey', () => {
  it('files a logo under its bank and its content', () => {
    const sha = 'a'.repeat(64);
    expect(sourceLogoKey('adb', sha, '.gif')).toBe(`logos/adb/${sha}.gif`);
    expect(() => sourceLogoKey('../x', sha, '.gif')).toThrow(RangeError);
  });
});
