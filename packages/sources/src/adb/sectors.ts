import type { Sector } from '@pintell/contracts';

import { sectorLabelKey } from '../shared/opportunity.js';

/**
 * ADB's sectors onto Pintell's: the labels of the CSRN listing's sector filter
 * (read 2026-09-25), plus the separate spellings ADB's bank manual uses for
 * the two it pairs there. A paired label maps to both keys; "Uncategorized"
 * maps to none.
 */
const ADB_SECTORS: readonly (readonly [string, readonly Sector[]])[] = [
  ['Agriculture and natural resources', ['agriculture']],
  ['Education', ['education']],
  ['Energy', ['energy']],
  ['Finance', ['finance']],
  ['Health and social protection', ['health', 'social_protection']],
  ['Industry and trade', ['industry_trade']],
  ['Information and communication technology', ['ict']],
  ['Multisector', ['multisector']],
  ['Public sector management', ['public_administration']],
  ['Transport', ['transport']],
  ['Transport, and information and communication technology', ['transport', 'ict']],
  ['Water and other urban infrastructure and services', ['water_urban']],
  ['Water and other Municipal Infrastructure and Services', ['water_urban']],
  ['Uncategorized', []],
];

export const ADB_SECTOR_TABLE: ReadonlyMap<string, readonly Sector[]> = new Map(
  ADB_SECTORS.map(([label, keys]) => [sectorLabelKey(label), keys]),
);

/**
 * OECD DAC purpose codes (IATI sector vocabulary 1) onto Pintell's sectors,
 * by their three-digit group: what ADB's IATI file states for a project.
 */
const DAC_GROUPS: Readonly<Record<string, readonly Sector[]>> = {
  '110': ['education'],
  '111': ['education'],
  '112': ['education'],
  '113': ['education'],
  '114': ['education'],
  '120': ['health'],
  '121': ['health'],
  '122': ['health'],
  '123': ['health'],
  '130': ['health'],
  '140': ['water_urban'],
  '150': ['public_administration'],
  '151': ['public_administration'],
  '152': ['public_administration'],
  '160': ['social_protection'],
  '210': ['transport'],
  '220': ['ict'],
  '230': ['energy'],
  '231': ['energy'],
  '232': ['energy'],
  '233': ['energy'],
  '234': ['energy'],
  '235': ['energy'],
  '236': ['energy'],
  '240': ['finance'],
  '250': ['industry_trade'],
  '310': ['agriculture'],
  '311': ['agriculture'],
  '312': ['agriculture'],
  '313': ['agriculture'],
  '321': ['industry_trade'],
  '322': ['industry_trade'],
  '323': ['industry_trade'],
  '331': ['industry_trade'],
  '332': ['industry_trade'],
  '410': ['environment'],
  '430': ['multisector'],
};

/** Pintell sectors for DAC purpose codes (`14031` → water and urban services). */
export function sectorsFromDacCodes(codes: readonly string[]): Sector[] {
  const keys = new Set<Sector>();
  for (const code of codes) {
    for (const key of DAC_GROUPS[code.slice(0, 3)] ?? []) {
      keys.add(key);
    }
  }
  return [...keys];
}
