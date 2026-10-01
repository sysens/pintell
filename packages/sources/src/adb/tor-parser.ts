import { z } from 'zod';

import { type HtmlDocument, textOf } from '../html/dom.js';
import { idText, indexedRows, isTicked, rowValue } from './oa-fields.js';

const positionSchema = z.object({
  origin: z.enum(['international', 'national']),
  title: z.string(),
  /** Minimum inputs in person-months, as printed. */
  personMonths: z.string(),
  place: z.string(),
});

/**
 * The Terms of Reference tab. A firm assignment lists its expert positions in
 * International and National tables; an individual one describes the single
 * position in prose (scope, tasks, minimum qualifications) with its places
 * and days of assignment. The schema doubles as the raw-payload shape.
 */
export const csrnTorSchema = z.object({
  expertise: z.string(),
  expertiseGroup: z.string(),
  keywords: z.string(),
  objective: z.string(),
  scope: z.string(),
  tasks: z.string(),
  minimumQualifications: z.string(),
  minimumGeneralExperienceYears: z.string(),
  minimumSpecificExperienceYears: z.string(),
  /** `required`, `desired`, `not required`, or blank. */
  regionalExperience: z.string(),
  positions: z.array(positionSchema),
  /** Which tables the team leader is to come from (the "Team Leadership from …" boxes). */
  teamLeaderFrom: z.array(z.enum(['international', 'national'])),
  places: z.array(z.object({ place: z.string(), days: z.string() })),
});
export type CsrnTor = z.infer<typeof csrnTorSchema>;
export type CsrnPosition = z.infer<typeof positionSchema>;

const TABLES = [
  {
    origin: 'international',
    table: 'atInternational',
    suffix: 'I',
    leader: 'TeamLeaderInternational',
  },
  { origin: 'national', table: 'atNational', suffix: 'N', leader: 'TeamLeaderNational' },
] as const;

const REGIONAL_EXPERIENCE = [
  ['mrbRequired', 'required'],
  ['mrbDesired', 'desired'],
  ['mrbNotRequired', 'not required'],
] as const;

/**
 * Parses the Terms of Reference tab, or null when the page carries neither
 * layout (an expired state, or a tab the CMS did not render).
 */
export function parseCsrnTor(page: HtmlDocument): CsrnTor | null {
  const firm = page.byId('mtiObjectiveF__xc_') !== undefined;
  const individual = page.byId('mtiObjective__xc_') !== undefined;
  if (!firm && !individual) {
    return null;
  }
  const positions = TABLES.flatMap(({ origin, table, suffix }) =>
    indexedRows(page, `${table}:mtiExpertise${suffix}`, 100, (index) => ({
      origin,
      title: idText(page, `${table}:mtiExpertise${suffix}:${index}`),
      personMonths: idText(page, `${table}:mtiDuration${suffix}:${index}`),
      place: idText(page, `${table}:mliPrimaryPlace${suffix}:${index}`),
    })),
  ).filter((position) => position.title !== '');
  return {
    expertise: firm ? rowValue(page, 'mtiExpertiseF__xc_') : idText(page, 'TORiExpertise'),
    expertiseGroup: idText(page, 'TORiExpertiseGroup'),
    keywords: firm ? rowValue(page, 'mtiTorKeywordsF__xc_') : idText(page, 'mtiTorKeywords'),
    objective: rowValue(page, firm ? 'mtiObjectiveF__xc_' : 'mtiObjective__xc_'),
    scope: rowValue(page, 'TORiScopeOfWork__xc_'),
    tasks: rowValue(page, 'TORiDetailedTask__xc_'),
    minimumQualifications: rowValue(page, 'TORiMinQualReq__xc_'),
    minimumGeneralExperienceYears: idText(page, 'mstMinGenExp'),
    minimumSpecificExperienceYears: idText(page, 'mstMinSpecificExp'),
    regionalExperience: REGIONAL_EXPERIENCE.find(([id]) => isTicked(page, id) === true)?.[1] ?? '',
    positions,
    teamLeaderFrom: TABLES.filter(
      ({ table, leader }) => isTicked(page, `${table}:${leader}:0`) === true,
    ).map(({ origin }) => origin),
    places: indexedRows(page, 'POATable:POAPlaceInput', 50, (index) => ({
      place: textOf(page.byId(`POATable:POAPlaceInput:${index}`)),
      days: textOf(page.byId(`POATable:POADayInput:${index}`)),
    })),
  };
}
