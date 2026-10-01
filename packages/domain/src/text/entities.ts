/**
 * HTML character references, decoded the way Python's `html.unescape` does —
 * the legacy canonicaliser relied on it, and a quote extracted before the
 * rewrite has to canonicalise to the same string after it.
 *
 * The named table is the HTML 4 set plus the HTML5 aliases that occur in
 * procurement notices. The full HTML5 table (2 231 names) is not carried: an
 * unknown name is left as literal text, which is what `html.unescape` does
 * too, so the only cost of a missing name is a quote that keeps `&name;` on
 * both sides of the comparison.
 */

/** Names for U+00A0…U+00FF, in code-point order. */
const LATIN1 = (
  'nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr ' +
  'deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 ' +
  'iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml ' +
  'Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash ' +
  'Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring ' +
  'aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve ' +
  'oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml'
).split(' ');

/** `name:codepoint` pairs outside the Latin-1 block. */
const OTHERS =
  'quot:34 amp:38 apos:39 lt:60 gt:62 QUOT:34 AMP:38 LT:60 GT:62 COPY:169 REG:174 ' +
  'OElig:338 oelig:339 Scaron:352 scaron:353 Yuml:376 fnof:402 circ:710 tilde:732 ' +
  'Alpha:913 Beta:914 Gamma:915 Delta:916 Epsilon:917 Zeta:918 Eta:919 Theta:920 ' +
  'Iota:921 Kappa:922 Lambda:923 Mu:924 Nu:925 Xi:926 Omicron:927 Pi:928 Rho:929 ' +
  'Sigma:931 Tau:932 Upsilon:933 Phi:934 Chi:935 Psi:936 Omega:937 alpha:945 beta:946 ' +
  'gamma:947 delta:948 epsilon:949 zeta:950 eta:951 theta:952 iota:953 kappa:954 ' +
  'lambda:955 mu:956 nu:957 xi:958 omicron:959 pi:960 rho:961 sigmaf:962 sigma:963 ' +
  'tau:964 upsilon:965 phi:966 chi:967 psi:968 omega:969 thetasym:977 upsih:978 piv:982 ' +
  'ensp:8194 emsp:8195 numsp:8199 puncsp:8200 thinsp:8201 ThinSpace:8201 hairsp:8202 ' +
  'zwnj:8204 zwj:8205 lrm:8206 rlm:8207 hyphen:8208 dash:8208 ndash:8211 mdash:8212 ' +
  'horbar:8213 lsquo:8216 rsquo:8217 rsquor:8217 sbquo:8218 lsquor:8218 ldquo:8220 ' +
  'rdquo:8221 rdquor:8221 bdquo:8222 ldquor:8222 dagger:8224 Dagger:8225 bull:8226 ' +
  'bullet:8226 hellip:8230 mldr:8230 permil:8240 prime:8242 Prime:8243 lsaquo:8249 ' +
  'rsaquo:8250 oline:8254 frasl:8260 euro:8364 image:8465 weierp:8472 real:8476 ' +
  'trade:8482 alefsym:8501 larr:8592 uarr:8593 rarr:8594 darr:8595 harr:8596 crarr:8629 ' +
  'lArr:8656 uArr:8657 rArr:8658 dArr:8659 hArr:8660 forall:8704 part:8706 exist:8707 ' +
  'empty:8709 nabla:8711 isin:8712 notin:8713 ni:8715 prod:8719 sum:8721 minus:8722 ' +
  'lowast:8727 radic:8730 prop:8733 infin:8734 ang:8736 and:8743 or:8744 cap:8745 ' +
  'cup:8746 int:8747 there4:8756 sim:8764 cong:8773 asymp:8776 ne:8800 equiv:8801 ' +
  'le:8804 ge:8805 sub:8834 sup:8835 nsub:8836 sube:8838 supe:8839 oplus:8853 ' +
  'otimes:8855 perp:8869 sdot:8901 lceil:8968 rceil:8969 lfloor:8970 rfloor:8971 ' +
  'lang:10216 rang:10217 loz:9674 spades:9824 clubs:9827 hearts:9829 diams:9830 ' +
  'check:10003 cross:10007 NonBreakingSpace:160 centerdot:183';

function buildTables(): { named: Map<string, string>; legacy: Set<string> } {
  const named = new Map<string, string>();
  LATIN1.forEach((name, offset) => named.set(name, String.fromCodePoint(0xa0 + offset)));
  for (const pair of OTHERS.split(' ')) {
    const [name, code] = pair.split(':');
    if (name !== undefined && code !== undefined) {
      named.set(name, String.fromCodePoint(Number(code)));
    }
  }
  // The references HTML5 still resolves without a trailing semicolon: the
  // Latin-1 block and the four markup characters, in both cases where HTML4 had them.
  const legacy = new Set([...LATIN1, 'quot', 'amp', 'lt', 'gt']);
  for (const upper of ['QUOT', 'AMP', 'LT', 'GT', 'COPY', 'REG']) {
    legacy.add(upper);
  }
  return { named, legacy };
}

const { named: NAMED, legacy: LEGACY } = buildTables();

/**
 * Windows-1252 meanings of C1 control code points. Word-processed notices
 * write `&#146;` for an apostrophe and `&#150;` for an en dash; browsers and
 * `html.unescape` both read them as cp1252, and so must this.
 */
const CP1252 = new Map<number, number>([
  [0x80, 0x20ac],
  [0x82, 0x201a],
  [0x83, 0x0192],
  [0x84, 0x201e],
  [0x85, 0x2026],
  [0x86, 0x2020],
  [0x87, 0x2021],
  [0x88, 0x02c6],
  [0x89, 0x2030],
  [0x8a, 0x0160],
  [0x8b, 0x2039],
  [0x8c, 0x0152],
  [0x8e, 0x017d],
  [0x91, 0x2018],
  [0x92, 0x2019],
  [0x93, 0x201c],
  [0x94, 0x201d],
  [0x95, 0x2022],
  [0x96, 0x2013],
  [0x97, 0x2014],
  [0x98, 0x02dc],
  [0x99, 0x2122],
  [0x9a, 0x0161],
  [0x9b, 0x203a],
  [0x9c, 0x0153],
  [0x9e, 0x017e],
  [0x9f, 0x0178],
]);

const REPLACEMENT = String.fromCodePoint(0xfffd);

function isDroppedCodePoint(code: number): boolean {
  const control = (code >= 0x01 && code <= 0x08) || code === 0x0b;
  const c0orDel = (code >= 0x0e && code <= 0x1f) || (code >= 0x7f && code <= 0x9f);
  const nonCharacter = (code >= 0xfdd0 && code <= 0xfdef) || (code & 0xfffe) === 0xfffe;
  return control || c0orDel || nonCharacter;
}

function decodeNumeric(digits: string, radix: 10 | 16): string {
  // Twelve digits is already far past U+10FFFF; longer runs are not parsed at all.
  if (digits.length > 12) {
    return REPLACEMENT;
  }
  const code = Number.parseInt(digits, radix);
  if (code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) {
    return REPLACEMENT;
  }
  if (code === 0x0d) {
    return '\r';
  }
  const mapped = CP1252.get(code);
  if (mapped !== undefined) {
    return String.fromCodePoint(mapped);
  }
  return isDroppedCodePoint(code) ? '' : String.fromCodePoint(code);
}

function decodeNamed(name: string, terminated: boolean): string | null {
  if (terminated) {
    const exact = NAMED.get(name);
    if (exact !== undefined) {
      return exact;
    }
  }
  // Longest legacy prefix, the rest kept verbatim: `&copy2024` reads as `©2024`.
  for (let length = name.length; length >= 2; length -= 1) {
    const prefix = name.slice(0, length);
    if (LEGACY.has(prefix)) {
      const decoded = NAMED.get(prefix) ?? '';
      return decoded + name.slice(length) + (terminated ? ';' : '');
    }
  }
  return null;
}

const REFERENCE_RE =
  /&(?:#(?<decimal>\d+);?|#[xX](?<hex>[0-9a-fA-F]+);?|(?<name>[A-Za-z][A-Za-z0-9]{0,31})(?<end>;?))/g;

/** Decodes every character reference in `text` once. Unknown names stay literal. */
export function decodeEntities(text: string): string {
  if (!text.includes('&')) {
    return text;
  }
  let output = '';
  let cursor = 0;
  for (const match of text.matchAll(REFERENCE_RE)) {
    const groups = match.groups ?? {};
    const { decimal, hex, name } = groups;
    let decoded: string | null = null;
    if (decimal !== undefined) {
      decoded = decodeNumeric(decimal, 10);
    } else if (hex !== undefined) {
      decoded = decodeNumeric(hex, 16);
    } else if (name !== undefined) {
      decoded = decodeNamed(name, groups.end === ';');
    }
    if (decoded !== null) {
      output += text.slice(cursor, match.index) + decoded;
      cursor = match.index + match[0].length;
    }
  }
  return output + text.slice(cursor);
}
