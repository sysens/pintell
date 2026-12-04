import { nameKey } from '@pintell/domain/compliance';
import { z } from 'zod';

import type { SanctionsRow } from './sanctions-csv.js';

const text = z.string().nullish();

const listSchema = z.object({
  response: z.object({
    ZPROCSUPP: z.array(
      z.object({
        SUPP_NAME: text,
        SUPP_TYPE_CODE: text,
        COUNTRY_NAME: text,
        ELIG_STAT: text,
        DEBAR_FROM_DATE: text,
        DEBAR_TO_DATE: text,
        DEBAR_REASON: text,
        ADD_SUPP_INFO: text,
      }),
    ),
  }),
});

const KINDS: Readonly<Record<string, string>> = { F: 'Firm', I: 'Individual' };
const BANKS: Readonly<Record<string, string>> = {
  adb: 'ADB',
  afdb: 'AfDB',
  ebrd: 'EBRD',
  idb: 'IDB',
};
const ALIAS =
  /\b(?:also known as|now known as|formerly known as|f\/k\/a|a\.?k\.?a\b\.?|d\/b\/a|doing business (?:as|under))\s+([^()*]+)/giu;

function clean(value: string | null | undefined): string | null {
  const cleaned = value?.replace(/\s+/g, ' ').trim() ?? '';
  return cleaned === '' ? null : cleaned;
}

function isoDate(value: string | null | undefined): string | null {
  return /^(\d{4}-\d{2}-\d{2})/.exec(value?.trim() ?? '')?.[1] ?? null;
}

/**
 * The World Bank's own list of debarred firms and individuals (Table 1 of
 * the debarred-firms page, read from the JSON the page itself loads). Its own
 * debarments say "World Bank"; a cross-debarment ("Cross Debarment: ADB")
 * says "ADB cross debarment", as the IDB's list writes it. 31 December 2999
 * stands for no end date. Also-known-as names in the notes become aliases.
 * The feed (`ref_collect.py`, `parse_wb_sanctions`) reads it the same way.
 */
export function parseWorldBankSanctions(body: string): SanctionsRow[] {
  const rows = listSchema.parse(JSON.parse(body)).response.ZPROCSUPP;
  return rows.flatMap((row) => {
    const name = clean(row.SUPP_NAME);
    if (name === null) {
      return [];
    }
    const reason = clean(row.DEBAR_REASON);
    const cross = (row.ELIG_STAT ?? '').toUpperCase().startsWith('X');
    const bank = cross ? /cross[-\s]*deb\w*\s*:?\s*([a-z]+)/iu.exec(reason ?? '')?.[1] : undefined;
    const until = isoDate(row.DEBAR_TO_DATE);
    const aliases = [...(row.ADD_SUPP_INFO ?? '').matchAll(ALIAS)]
      .map((found) => (found[1] ?? '').replace(/^[\s,;]+|[\s,;]+$/g, ''))
      .filter((alias) => alias !== '' && alias !== name);
    return [
      {
        name,
        nameKey: nameKey(name),
        aliases: [...new Set(aliases)],
        entityKind: KINDS[row.SUPP_TYPE_CODE ?? ''] ?? null,
        nationality: null,
        country: clean(row.COUNTRY_NAME),
        sanctionedBy: !cross
          ? 'World Bank'
          : bank === undefined
            ? reason
            : `${BANKS[bank.toLowerCase()] ?? bank.toUpperCase()} cross debarment`,
        practice: cross ? null : reason,
        fromDate: isoDate(row.DEBAR_FROM_DATE),
        untilDate: until === null || until >= '2999' ? null : until,
      },
    ];
  });
}
