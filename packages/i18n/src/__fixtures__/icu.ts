/**
 * A reader for the ICU MessageFormat subset next-intl supports: arguments
 * (`{name}`, `{n, number}`), `plural`/`selectordinal`/`select` with nested
 * messages, `#`, apostrophe quoting and rich-text tags (`<b>…</b>`). It
 * reports what a message needs from its caller, so every locale can be
 * checked to need exactly what the English message needs.
 */
export interface IcuSummary {
  /** `name:type`, e.g. `count:plural`, `zone:simple`, `b:tag`. */
  readonly arguments: ReadonlySet<string>;
  /** Selectors used by each plural/select argument. */
  readonly selectors: ReadonlyMap<string, readonly string[]>;
}

const BRANCHING = new Set(['plural', 'selectordinal', 'select']);

export function summariseIcu(text: string): IcuSummary {
  const found = new Set<string>();
  const selectors = new Map<string, string[]>();
  let index = 0;

  function fail(reason: string): never {
    throw new Error(`${reason} at ${index} in: ${text}`);
  }

  function skipSpaces(): void {
    while (index < text.length && /\s/.test(text.charAt(index))) {
      index += 1;
    }
  }

  function parseBody(depth: number): void {
    while (index < text.length) {
      const char = text.charAt(index);
      if (char === "'") {
        const next = text.charAt(index + 1);
        if (next === "'") {
          index += 2;
        } else if ('{}#<'.includes(next) && next !== '') {
          const end = text.indexOf("'", index + 1);
          if (end === -1) {
            fail('Unterminated quote');
          }
          index = end + 1;
        } else {
          index += 1;
        }
      } else if (char === '{') {
        index += 1;
        parseArgument(depth);
      } else if (char === '}') {
        if (depth === 0) {
          fail('Unbalanced "}"');
        }
        return;
      } else if (char === '<') {
        const tag = /^<(\/?)([a-zA-Z][\w-]*)>/.exec(text.slice(index));
        if (tag?.[2] === undefined) {
          fail('Invalid tag');
        }
        if (tag[1] === '') {
          found.add(`${tag[2]}:tag`);
        }
        index += tag[0].length;
      } else {
        index += 1;
      }
    }
    if (depth > 0) {
      fail('Unbalanced "{"');
    }
  }

  function parseArgument(depth: number): void {
    const head = /^\s*([A-Za-z_]\w*)\s*(?:,\s*([a-z]+)\s*)?/.exec(text.slice(index));
    if (head?.[1] === undefined) {
      fail('Invalid argument');
    }
    const name = head[1];
    const type = head[2] ?? 'simple';
    index += head[0].length;
    found.add(`${name}:${type}`);
    if (text.charAt(index) === '}') {
      index += 1;
      return;
    }
    if (text.charAt(index) !== ',') {
      fail('Expected "," or "}"');
    }
    index += 1;
    if (!BRANCHING.has(type)) {
      const end = text.indexOf('}', index);
      if (end === -1) {
        fail('Unterminated argument style');
      }
      index = end + 1;
      return;
    }
    const used: string[] = [];
    for (;;) {
      skipSpaces();
      if (text.charAt(index) === '}') {
        index += 1;
        break;
      }
      const selector = /^(offset:\d+|=\d+|[\w-]+)\s*/.exec(text.slice(index));
      if (selector?.[1] === undefined) {
        fail('Invalid selector');
      }
      index += selector[0].length;
      if (selector[1].startsWith('offset:')) {
        continue;
      }
      used.push(selector[1]);
      if (text.charAt(index) !== '{') {
        fail('Expected "{" after selector');
      }
      index += 1;
      parseBody(depth + 1);
      index += 1;
    }
    selectors.set(name, used);
  }

  parseBody(0);
  return { arguments: found, selectors };
}
