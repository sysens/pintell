import { type Cheerio, load } from 'cheerio';

import { type DomElement, localName } from '../internal/dom.js';

/**
 * Removed with everything inside: they run code, pull in other documents or
 * media, or animate an attribute into doing so.
 */
const REMOVED = new Set([
  'script',
  'foreignobject',
  'iframe',
  'object',
  'embed',
  'audio',
  'video',
  'canvas',
  'image',
  'feimage',
  'animate',
  'animatemotion',
  'animatetransform',
  'set',
  'discard',
  'handler',
  'listener',
  'metadata',
]);
/** A link around a logo: the drawing inside is kept, the link is not. */
const UNWRAPPED = new Set(['a']);
/** Attributes that address a resource; only a reference within the file survives. */
const REFERENCES = new Set(['href', 'src']);
const SCRIPT_URL = /^\s*(?:javascript|vbscript|data):/iu;
const EXTERNAL_CSS_URL = /url\(\s*(?!['"]?\s*#)[^)]*\)/giu;
const CSS_IMPORT = /@import[^;]*;?/giu;
const DRAWN = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text']);
const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const COLOUR = /^#[0-9a-f]{6}$/iu;
/** Margin around a mark composed onto a backdrop, as a share of its larger side. */
const BACKDROP_MARGIN = 0.125;

export type SvgLogo =
  | { readonly ok: true; readonly svg: string }
  | {
      readonly ok: false;
      readonly reason: 'not_an_image' | 'svg_without_drawing' | 'svg_without_size';
    };

function cleanCss(css: string): string {
  return css.replace(CSS_IMPORT, '').replace(EXTERNAL_CSS_URL, 'none');
}

function cleanAttributes(element: Cheerio<DomElement>, attribs: Record<string, string>): void {
  for (const [name, value] of Object.entries(attribs)) {
    const local = name.slice(name.indexOf(':') + 1).toLowerCase();
    const unsafe =
      local.startsWith('on') ||
      (REFERENCES.has(local) && !value.trim().startsWith('#')) ||
      SCRIPT_URL.test(value);
    if (unsafe) {
      element.removeAttr(name);
    } else if (local === 'style' || value.includes('url(')) {
      element.attr(name, cleanCss(value));
    }
  }
}

/** The drawing's box: its `viewBox`, else its plain width and height. */
function boxOf(svg: Cheerio<DomElement>): readonly [number, number, number, number] | null {
  const box = (svg.attr('viewBox') ?? '')
    .trim()
    .split(/[\s,]+/u)
    .map(Number);
  const [x = 0, y = 0, width = 0, height = 0] = box;
  if (box.length === 4 && box.every(Number.isFinite) && width > 0 && height > 0) {
    return [x, y, width, height];
  }
  const plain = [svg.attr('width'), svg.attr('height')].map((value) =>
    /^\d+(?:\.\d+)?(?:px)?$/u.test(value ?? '') ? Number.parseFloat(value ?? '') : 0,
  );
  const [plainWidth = 0, plainHeight = 0] = plain;
  return plainWidth > 0 && plainHeight > 0 ? [0, 0, plainWidth, plainHeight] : null;
}

const round = (value: number): string => String(Math.round(value * 1000) / 1000);

/** A square of `colour` behind the mark, with a margin, the mark centred on it. */
function composeBackdrop(
  svg: Cheerio<DomElement>,
  box: readonly [number, number, number, number],
  colour: string,
): void {
  const [x, y, width, height] = box;
  const side = Math.max(width, height) * (1 + 2 * BACKDROP_MARGIN);
  const left = round(x + width / 2 - side / 2);
  const top = round(y + height / 2 - side / 2);
  svg.attr('viewBox', `${left} ${top} ${round(side)} ${round(side)}`);
  svg.attr('width', round(side));
  svg.attr('height', round(side));
  svg.prepend(
    `<rect x="${left}" y="${top}" width="${round(side)}" height="${round(side)}" fill="${colour}"/>`,
  );
}

/**
 * A bank's SVG logo made safe to store and serve: scripts, embedded documents,
 * media, animation, event handlers and every reference outside the file are
 * removed, and only the `<svg>` element itself is kept (no doctype, so no
 * entity tricks). `backdrop` is the colour the bank shows a white mark on.
 */
export function svgLogo(text: string, backdrop: string | null): SvgLogo {
  if (backdrop !== null && !COLOUR.test(backdrop)) {
    throw new RangeError(`backdrop must be a #rrggbb colour, not ${backdrop}`);
  }
  const $ = load(text, { xml: true });
  const svg = $.root().children().first();
  const root = svg.get(0);
  if (root === undefined || localName(root) !== 'svg') {
    return { ok: false, reason: 'not_an_image' };
  }
  const namespace = svg.attr('xmlns');
  if (namespace !== undefined && namespace !== SVG_NAMESPACE) {
    return { ok: false, reason: 'not_an_image' };
  }
  svg.attr('xmlns', SVG_NAMESPACE);
  for (const element of [root, ...svg.find('*').toArray()]) {
    const name = localName(element);
    const node = $(element);
    if (REMOVED.has(name)) {
      node.remove();
    } else if (UNWRAPPED.has(name)) {
      node.replaceWith(node.contents());
    } else {
      cleanAttributes(node, { ...element.attribs });
      if (name === 'style') {
        node.text(cleanCss(node.text()));
      }
    }
  }
  if (
    !svg
      .find('*')
      .toArray()
      .some((element) => DRAWN.has(localName(element)))
  ) {
    return { ok: false, reason: 'svg_without_drawing' };
  }
  if (backdrop !== null) {
    const box = boxOf(svg);
    if (box === null) {
      return { ok: false, reason: 'svg_without_size' };
    }
    composeBackdrop(svg, box, backdrop);
  }
  return { ok: true, svg: $.xml(svg) };
}
