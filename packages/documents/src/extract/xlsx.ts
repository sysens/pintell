import { load } from 'cheerio';

import {
  attribute,
  type DomDocument,
  type DomElement,
  elementsNamed,
  localName,
  textContent,
} from '../internal/dom.js';
import { findZipEntry, listZipEntries, readZipEntry, type ZipEntry } from '../internal/zip.js';
import { preflightOfficeZip } from './docx.js';
import { TextCollector } from './text-cap.js';
import type { ExtractionOutcome } from './types.js';

/** Largest single XML part inflated; a worksheet past this is data, not a document. */
const MAX_PART_BYTES = 64 * 1024 * 1024;
/** Empty cells kept between two filled ones, so a sparse row keeps its column alignment. */
const MAX_GAP_CELLS = 8;

interface Sheet {
  readonly name: string;
  readonly path: string;
}

class XlsxError extends Error {
  constructor(
    readonly reason: 'malformed' | 'too_large',
    message: string,
  ) {
    super(message);
  }
}

function readPart(bytes: Uint8Array, entries: readonly ZipEntry[], path: string): string | null {
  const entry = findZipEntry(entries, path);
  if (entry === undefined) {
    return null;
  }
  const result = readZipEntry(bytes, entry, MAX_PART_BYTES);
  if (!result.ok) {
    const reason = result.reason === 'too_large' ? 'too_large' : 'malformed';
    throw new XlsxError(reason, `cannot read ${path}: ${result.reason}`);
  }
  return result.data.toString('utf8');
}

function parseXml(xml: string): DomDocument {
  const root = load(xml, { xml: true }).root()[0];
  if (root === undefined) {
    throw new XlsxError('malformed', 'XML part did not parse');
  }
  return root;
}

/** Resolves a relationship target against `xl/`, the workbook's own folder. */
function resolveTarget(target: string): string {
  const parts = (target.startsWith('/') ? target.slice(1) : `xl/${target}`).split('/');
  const resolved: string[] = [];
  for (const part of parts) {
    if (part === '..') {
      resolved.pop();
    } else if (part !== '.' && part !== '') {
      resolved.push(part);
    }
  }
  return resolved.join('/');
}

function sheetsOf(bytes: Uint8Array, entries: readonly ZipEntry[]): Sheet[] {
  const workbook = readPart(bytes, entries, 'xl/workbook.xml');
  if (workbook === null) {
    throw new XlsxError('malformed', 'no xl/workbook.xml');
  }
  const rels = readPart(bytes, entries, 'xl/_rels/workbook.xml.rels') ?? '';
  const targets = new Map<string, string>();
  for (const relationship of elementsNamed(parseXml(rels), 'relationship')) {
    const id = attribute(relationship, 'Id');
    const target = attribute(relationship, 'Target');
    if (id !== undefined && target !== undefined) {
      targets.set(id, resolveTarget(target));
    }
  }
  return elementsNamed(parseXml(workbook), 'sheet').map((sheet, index) => {
    const id = attribute(sheet, 'id');
    const path =
      (id === undefined ? undefined : targets.get(id)) ?? `xl/worksheets/sheet${index + 1}.xml`;
    return { name: attribute(sheet, 'name') ?? `Sheet${index + 1}`, path };
  });
}

/** Phonetic guides (`rPh`) repeat a reading of the string and are not its text. */
const isPhonetic = (element: DomElement): boolean => localName(element) === 'rph';

function sharedStrings(bytes: Uint8Array, entries: readonly ZipEntry[]): string[] {
  const xml = readPart(bytes, entries, 'xl/sharedStrings.xml');
  if (xml === null) {
    return [];
  }
  return elementsNamed(parseXml(xml), 'si').map((item) => textContent(item, isPhonetic));
}

function childNamed(element: DomElement, name: string): DomElement | undefined {
  return elementsNamed(element, name)[0];
}

function cellText(cell: DomElement, strings: readonly string[]): string {
  const type = attribute(cell, 't');
  if (type === 'inlineStr') {
    const inline = childNamed(cell, 'is');
    return inline === undefined ? '' : textContent(inline, isPhonetic);
  }
  const valueElement = childNamed(cell, 'v');
  const value = valueElement === undefined ? '' : textContent(valueElement).trim();
  if (type === 's') {
    return strings[Number.parseInt(value, 10)] ?? '';
  }
  if (type === 'b') {
    return value === '1' ? 'TRUE' : 'FALSE';
  }
  // Numbers are written as stored. Dates are serial numbers in the file and
  // stay so here: rendering them needs the style table, which is not read.
  return value;
}

/** Zero-based column of a cell reference (`C7` → 2), or `null` without one. */
function columnIndex(reference: string | undefined): number | null {
  const letters = /^([A-Z]+)\d*$/i.exec(reference ?? '')?.[1]?.toUpperCase();
  if (letters === undefined) {
    return null;
  }
  let index = 0;
  for (const letter of letters) {
    index = index * 26 + (letter.charCodeAt(0) - 64);
  }
  return index - 1;
}

function rowLine(row: DomElement, strings: readonly string[]): string {
  const cells: string[] = [];
  let expected = 0;
  for (const cell of elementsNamed(row, 'c')) {
    const text = cellText(cell, strings).replace(/\s+/g, ' ').trim();
    const column = columnIndex(attribute(cell, 'r')) ?? expected;
    if (text !== '') {
      const gap = cells.length === 0 ? 0 : Math.min(Math.max(column - expected, 0), MAX_GAP_CELLS);
      cells.push(...Array<string>(gap).fill(''), text);
    }
    expected = column + 1;
  }
  return cells.join(' | ');
}

/**
 * XLSX text without a spreadsheet library: shared strings plus each sheet's
 * rows, one ` | `-separated line per row, under a `Sheet: <name>` line.
 * Formula results are read as cached in the file; formulas are not evaluated.
 */
export function extractXlsx(bytes: Uint8Array, maxChars: number): ExtractionOutcome {
  const preflight = preflightOfficeZip(bytes);
  if (!preflight.ok) {
    return { kind: 'failed', format: 'xlsx', reason: preflight.reason, detail: preflight.detail };
  }
  const entries = listZipEntries(bytes) ?? [];
  const collector = new TextCollector(maxChars);
  try {
    const strings = sharedStrings(bytes, entries);
    for (const sheet of sheetsOf(bytes, entries)) {
      if (collector.full) {
        break;
      }
      const xml = readPart(bytes, entries, sheet.path);
      if (xml === null) {
        continue;
      }
      collector.add(`Sheet: ${sheet.name}\n`);
      for (const row of elementsNamed(parseXml(xml), 'row')) {
        const line = rowLine(row, strings);
        if (line !== '') {
          collector.add(`${line}\n`);
        }
      }
      collector.add('\n');
    }
  } catch (error) {
    if (error instanceof XlsxError) {
      return { kind: 'failed', format: 'xlsx', reason: error.reason, detail: error.message };
    }
    throw error;
  }
  const { text, truncated } = collector.finish();
  const extraction = {
    format: 'xlsx',
    text,
    pageCount: null,
    hasTextLayer: text.length > 0,
    truncated,
  } as const;
  return { kind: 'ok', extraction };
}
