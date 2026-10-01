/** C0 and C1 controls, DEL, and bidirectional overrides (which can disguise `exe.pdf` as `fdp.exe`). */
// eslint-disable-next-line no-control-regex -- matching control characters is the point
const UNSAFE = /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const MAX_LENGTH = 180;
const GRAPHEMES = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/**
 * A filename safe to put in a header and to show a user.
 *
 * Path components are dropped (both separators: uploads come from Windows
 * too), control and bidi characters removed, quotes and backslashes replaced,
 * whitespace collapsed, and leading dots and trailing dots or spaces trimmed
 * (a leading dot hides a file; Windows drops trailing ones). Long names are
 * shortened keeping the extension. An empty result becomes `fallback`.
 */
export function sanitizeFilename(raw: string, fallback = 'document'): string {
  const base = raw.normalize('NFC').split(/[/\\]/).pop() ?? '';
  let name = base
    .replace(UNSAFE, '')
    .replace(/["\\]/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+/, '')
    .replace(/[.\s]+$/, '');
  // Counted and cut in grapheme clusters, so a name never ends in half an
  // emoji or a letter without its combining accent.
  const graphemes = Array.from(GRAPHEMES.segment(name), (part) => part.segment);
  if (graphemes.length > MAX_LENGTH) {
    const dot = name.lastIndexOf('.');
    const extension = dot > 0 && name.length - dot <= 11 ? name.slice(dot) : '';
    const kept = MAX_LENGTH - Array.from(GRAPHEMES.segment(extension)).length;
    name = graphemes.slice(0, kept).join('').trimEnd() + extension;
  }
  return name === '' ? fallback : name;
}

/** RFC 5987 `ext-value` encoding (percent-encode everything outside `attr-char`). */
function encodeExtValue(value: string): string {
  return encodeURIComponent(value).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

/**
 * `Content-Disposition` with an ASCII fallback and the exact UTF-8 name
 * (RFC 6266): browsers that understand `filename*` show the real name, the rest
 * a transliteration-free ASCII one.
 */
export function contentDisposition(
  filename: string,
  disposition: 'inline' | 'attachment' = 'inline',
): string {
  const safe = sanitizeFilename(filename);
  const ascii = safe.replace(/[^\x20-\x7e]/g, '_');
  return `${disposition}; filename="${ascii}"; filename*=UTF-8''${encodeExtValue(safe)}`;
}
