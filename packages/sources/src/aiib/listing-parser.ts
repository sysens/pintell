import { UpstreamParseError } from '../errors.js';

const FIELDS = ['id', 'cd', 'mb', 'pj', 'ds', 'cr', 'sd', 'pc', 'st', 'ct', 'tp', 'dc'] as const;
type AiibField = (typeof FIELDS)[number];

/** One row from AIIB's static procurement register. Field names mirror its published file. */
export type AiibRow = Readonly<Record<AiibField, string>>;

const FIELD_SET: ReadonlySet<string> = new Set(FIELDS);

function isField(key: string): key is AiibField {
  return FIELD_SET.has(key);
}

/**
 * Parses only the `var ppoData = [{key:"value"}]` grammar AIIB publishes.
 * The file is remote content, so it is deliberately never evaluated as JavaScript.
 */
export function parseAiibListing(script: string, url: string): AiibRow[] {
  const reader = new AiibScriptReader(script, url);
  return reader.read();
}

class AiibScriptReader {
  #at = 0;

  constructor(
    private readonly input: string,
    private readonly url: string,
  ) {}

  read(): AiibRow[] {
    this.space();
    this.literal('var');
    this.space(true);
    this.literal('ppoData');
    this.space();
    this.char('=');
    this.space();
    this.char('[');
    const rows: AiibRow[] = [];
    this.space();
    while (this.peek() !== ']') {
      rows.push(this.row());
      this.space();
      if (this.peek() !== ',') break;
      this.#at += 1;
      this.space();
    }
    this.char(']');
    this.space();
    if (this.peek() === ';') this.#at += 1;
    this.space();
    if (this.#at !== this.input.length || rows.length === 0) this.fail('invalid array terminator');
    return rows;
  }

  private row(): AiibRow {
    this.char('{');
    const result: Partial<Record<AiibField, string>> = {};
    this.space();
    const seen = new Set<string>();
    while (this.peek() !== '}') {
      const key = this.identifier();
      if (seen.has(key)) this.fail(`repeated field ${key}`);
      seen.add(key);
      this.space();
      this.char(':');
      this.space();
      const value = this.string();
      // A field AIIB adds later is read past, so a new column never stops the sync.
      if (isField(key)) result[key] = value;
      this.space();
      if (this.peek() !== ',') break;
      this.#at += 1;
      this.space();
    }
    this.char('}');
    for (const key of FIELDS) if (result[key] === undefined) this.fail(`missing field ${key}`);
    return result as AiibRow;
  }

  private string(): string {
    this.char('"');
    let value = '';
    while (this.#at < this.input.length) {
      const char = this.input[this.#at++] ?? '';
      if (char === '"') return value;
      if (char !== '\\') {
        if (char < ' ') this.fail('control character in string');
        value += char;
        continue;
      }
      const escaped = this.input[this.#at++] ?? '';
      const simple: Readonly<Record<string, string>> = {
        '"': '"',
        '\\': '\\',
        '/': '/',
        b: '\b',
        f: '\f',
        n: '\n',
        r: '\r',
        t: '\t',
      };
      if (escaped === 'u') {
        const hex = this.input.slice(this.#at, this.#at + 4);
        if (!/^[0-9a-f]{4}$/iu.test(hex)) this.fail('invalid unicode escape');
        value += String.fromCharCode(Number.parseInt(hex, 16));
        this.#at += 4;
      } else if (simple[escaped] !== undefined) {
        value += simple[escaped];
      } else {
        this.fail('invalid string escape');
      }
    }
    this.fail('unterminated string');
  }

  private identifier(): string {
    const match = /^[A-Za-z_$][\w$]*/u.exec(this.input.slice(this.#at, this.#at + 64));
    if (match === null) this.fail('expected field name');
    this.#at += match[0].length;
    return match[0];
  }

  private literal(value: string): void {
    if (!this.input.startsWith(value, this.#at)) this.fail(`expected ${value}`);
    this.#at += value.length;
  }

  private char(value: string): void {
    if (this.peek() !== value) this.fail(`expected ${value}`);
    this.#at += 1;
  }

  private space(required = false): void {
    const start = this.#at;
    while (/\s/u.test(this.input[this.#at] ?? '')) this.#at += 1;
    if (required && start === this.#at) this.fail('expected whitespace');
  }

  private peek(): string {
    return this.input[this.#at] ?? '';
  }

  private fail(reason: string): never {
    throw new UpstreamParseError(
      'aiib',
      'procurement listing',
      `${reason} at byte ${this.#at}`,
      this.url,
    );
  }
}
