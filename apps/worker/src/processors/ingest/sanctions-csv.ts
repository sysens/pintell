import { nameKey } from '@pintell/domain/compliance';

/** One row of a debarment list, as `sanctions_entries` stores it. */
export interface SanctionsRow {
  readonly name: string;
  readonly nameKey: string;
  readonly aliases: string[];
  readonly entityKind: string | null;
  readonly nationality: string | null;
  readonly country: string | null;
  readonly sanctionedBy: string | null;
  readonly practice: string | null;
  readonly fromDate: string | null;
  readonly untilDate: string | null;
}

/** RFC 4180 fields: quoted fields may hold commas, doubled quotes and line breaks. */
export function csvRecords(text: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text.charAt(index);
    if (quoted) {
      if (char === '"' && text.charAt(index + 1) === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      record.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text.charAt(index + 1) === '\n') {
        index += 1;
      }
      record.push(field);
      records.push(record);
      record = [];
      field = '';
    } else {
      field += char;
    }
  }
  if (field !== '' || record.length > 0) {
    record.push(field);
    records.push(record);
  }
  return records.filter((row) => row.some((cell) => cell.trim() !== ''));
}

function clean(value: string | undefined): string | null {
  const text = value?.replace(/\s+/g, ' ').trim() ?? '';
  return text === '' ? null : text;
}

/** `2009-07-10T00:00` → `2009-07-10`; "Ongoing", blanks and anything else → null. */
function isoDate(value: string | undefined): string | null {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value?.trim() ?? '');
  return match?.[1] ?? null;
}

/**
 * The IDB's "Dataset of Sanctioned firms and individuals" (IDB Open Data,
 * CC BY 4.0): the IDB's own sanctions and the cross-debarments of the 2010
 * agreement (World Bank, ADB, EBRD, AfDB). Columns are found by their header,
 * so a reordered file still reads; a row without a name is skipped.
 */
export function parseIdbSanctions(text: string): SanctionsRow[] {
  const [header, ...rows] = csvRecords(text.replace(/^\uFEFF/, ''));
  if (header === undefined) {
    return [];
  }
  const column = (name: string): number =>
    header.findIndex((cell) => cell.trim().toLowerCase() === name.toLowerCase());
  const at = (row: readonly string[], name: string): string | undefined => {
    const index = column(name);
    return index < 0 ? undefined : row[index];
  };
  return rows.flatMap((row) => {
    const name = clean(at(row, 'Title'));
    if (name === null) {
      return [];
    }
    const aliases = (at(row, 'Other Name') ?? '')
      .split(/[;|]/)
      .map((alias) => alias.trim())
      .filter((alias) => alias !== '' && alias !== name);
    return [
      {
        name,
        nameKey: nameKey(name),
        aliases,
        entityKind: clean(at(row, 'Entity')),
        nationality: clean(at(row, 'Nationality')),
        country: clean(at(row, 'Country')),
        sanctionedBy: clean(at(row, 'Source')),
        practice: clean(at(row, 'Prohibited Practice')),
        fromDate: isoDate(at(row, 'From')),
        untilDate: isoDate(at(row, 'To')),
      },
    ];
  });
}
