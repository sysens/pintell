import type {
  BudgetType,
  CostEstimate,
  EvaluationPart,
  EvaluationScheme,
  ExpertOrigin,
  KeyPosition,
  OpportunityDetails,
} from '@pintell/contracts';

import { mapSectors } from '../shared/opportunity.js';
import { clipAtWord, collapseWhitespace, firstNonBlank } from '../shared/text.js';
import type { SourceOpportunity } from '../types.js';
import { correspondenceContact } from './contacts.js';
import type { CsrnRecord } from './csrn-reader.js';
import type { CsrnRow } from './listing-parser.js';
import {
  CMS_COLUMN_WIDTHS,
  columnText,
  cutByColumn,
  parseAmount,
  parseCmsDate,
} from './oa-fields.js';
import { ADB_SECTOR_TABLE } from './sectors.js';

const CURRENCY_CODE = /^[A-Z]{3}$/u;
const TEAM_LEADER = /\bteam\s+leader\b/iu;
const DEPUTY = /\bdeputy\b/iu;
const TOTAL_ROW = /^total$/iu;

/**
 * One CSRN as the universal opportunity model. Every fact comes from the
 * CSRN's own tabs; what a tab does not state stays null. A CSRN is open for
 * submissions by construction — the CMS lists open notices only.
 */
export function csrnOpportunity(
  row: CsrnRow,
  record: CsrnRecord,
  sectorLabels: readonly string[],
  portalUrl: string,
): SourceOpportunity {
  const { profile, dataSheet } = record;
  const budgetType = budgetTypeOf(record);
  const details: OpportunityDetails = {
    submission: {
      contact: correspondenceContact(profile, dataSheet),
      format: null,
      language: null,
      clarificationDeadline: parseCmsDate(dataSheet?.clarificationDeadline ?? ''),
      proposalValidity: parseCmsDate(dataSheet?.proposalValidity ?? ''),
    },
    costEstimate: costEstimate(record, budgetType),
    evaluation: evaluationScheme(record),
    positions: positions(record),
    // The CMS publishes no per-notice link a guest can build (config
    // `listingUrl`), so the vendor is sent to its listing. Its one search box
    // looks only in the Expertise column, never in the title or the number, so
    // that column's text as the listing prints it is what finds this notice;
    // a row without one has nothing to type and is found in the list by title.
    applyChannel: {
      kind: 'portal',
      url: portalUrl,
      deepLink: false,
      reference: nullable(row.expertise, 200),
    },
    engagementMonths: engagementMonths(profile.engagementDuration, profile.engagementUnit, row),
    contractType: nullable(firstNonBlank(profile.contractType, dataSheet?.contractType), 200),
    eligibility: {
      openToNonMemberCountries: profile.openToNonMemberCountries,
      personnelCountries: nullable(dataSheet?.eligibleCountriesForPersonnel ?? '', 1000),
      nationalCountries: profile.countryOfEligibility
        .slice(0, 100)
        .map((name) => clipAtWord(name, 200)),
    },
    terms: terms(record),
  };
  return {
    kind: 'current',
    sectorLabels: [...sectorLabels],
    sectors: mapSectors(sectorLabels, ADB_SECTOR_TABLE),
    budgetType,
    details,
  };
}

function nullable(text: string | undefined, max: number): string | null {
  const value = collapseWhitespace(text ?? '');
  return value === '' ? null : clipAtWord(value, max);
}

/** Prose keeps its line breaks. */
function prose(text: string, max: number): string | null {
  const value = text.trim();
  return value === '' ? null : clipAtWord(value, max);
}

/** The profile's own radio; a data sheet's "maximum budget for the Services" line says so too. */
function budgetTypeOf(record: CsrnRecord): BudgetType | null {
  if (record.profile.budgetType !== '') {
    return record.profile.budgetType;
  }
  return record.dataSheet?.maximumBudget === undefined || record.dataSheet.maximumBudget === ''
    ? null
    : 'maximum';
}

function costEstimate(record: CsrnRecord, budgetType: BudgetType | null): CostEstimate | null {
  const { cost, profile } = record;
  const currency = firstNonBlank(cost?.currency, profile.budgetCurrency);
  if (cost === null || !CURRENCY_CODE.test(currency)) {
    return null;
  }
  return {
    currency,
    items: cost.items.slice(0, 50).flatMap((item) => {
      const amount = parseAmount(item.amount);
      return amount === null
        ? []
        : [
            {
              label: clipAtWord(item.label, 300),
              description: nullable(item.description, 2000),
              amount,
              competitive: item.competitive,
            },
          ];
    }),
    competitiveSubtotal: parseAmount(cost.competitiveSubtotal),
    nonCompetitiveSubtotal: parseAmount(cost.nonCompetitiveSubtotal),
    total: parseAmount(cost.total),
    budgetType,
  };
}

/** The part of the evaluation a top-level ADB criterion belongs to, from its wording. */
function partOf(label: string): EvaluationPart {
  if (/personnel/iu.test(label)) {
    return 'personnel';
  }
  if (/approach|methodolog|work\s*plan/iu.test(label)) {
    return 'approach';
  }
  return /qualification|experience/iu.test(label) ? 'firm_experience' : 'other';
}

function evaluationScheme(record: CsrnRecord): EvaluationScheme | null {
  const { evaluation, dataSheet } = record;
  if (evaluation === null) {
    return null;
  }
  const totalRow = evaluation.rows.find(
    (row) => row.level === 'section' && TOTAL_ROW.test(row.label),
  );
  const totalPoints = parseAmount(totalRow?.points ?? '');
  const criteria: EvaluationScheme['criteria'] = [];
  let section = '';
  let group = '';
  for (const row of evaluation.rows.slice(0, 200)) {
    if (row === totalRow) {
      continue;
    }
    const maxPoints = parseAmount(row.points);
    if (row.level === 'section') {
      section = row.label;
      group = '';
    } else if (row.level === 'group') {
      group = row.label;
    }
    // Groups and their lines only ever break the personnel part down.
    const parent =
      row.level === 'section' ? '' : row.level === 'group' ? section : group || section;
    criteria.push({
      label: clipAtWord(row.label, 500),
      part: row.level === 'section' ? partOf(row.label) : 'personnel',
      group: nullable(parent, 300),
      maxPoints,
      weightPercent:
        maxPoints === null || totalPoints === null || totalPoints === 0
          ? null
          : Math.min(100, Math.round((maxPoints / totalPoints) * 1000) / 10),
      passThreshold: null,
      evidenceRequired: null,
    });
  }
  return {
    criteria,
    totalPoints,
    passThreshold: parseAmount(dataSheet?.minimumTechnicalScore ?? ''),
    personnelWeights: evaluation.personnelWeights.flatMap((weight) => {
      const percent = parseAmount(weight.percent);
      return percent === null || percent > 100
        ? []
        : [
            {
              origin: weight.origin,
              aspect: weight.aspect,
              label: clipAtWord(firstNonBlank(weight.label, weight.aspect), 300),
              weightPercent: percent,
            },
          ];
    }),
  };
}

function originOf(source: string): ExpertOrigin | null {
  const text = source.toLowerCase();
  if (text.includes('international')) {
    return 'international';
  }
  return text.includes('national') ? 'national' : null;
}

/**
 * The key positions. A firm assignment lists them in its ToR tables, the team
 * leader named in the title and drawn from the table ADB ticks for team
 * leadership; an individual assignment is its one position.
 */
function positions(record: CsrnRecord): KeyPosition[] {
  const { tor, profile } = record;
  if (tor !== null && tor.positions.length > 0) {
    return tor.positions.slice(0, 200).map((position) => ({
      title: clipAtWord(position.title, 300),
      count: 1,
      personMonths: parseAmount(position.personMonths),
      inputs: null,
      origin: position.origin,
      isTeamLeader:
        TEAM_LEADER.test(position.title) &&
        !DEPUTY.test(position.title) &&
        (tor.teamLeaderFrom.length === 0 || tor.teamLeaderFrom.includes(position.origin)),
      placeOfAssignment: nullable(position.place, 300),
      minimumQualifications: null,
    }));
  }
  const title = firstNonBlank(
    columnText(profile.packageName, CMS_COLUMN_WIDTHS.packageName),
    tor?.expertise,
  );
  if (profile.consultantType.toLowerCase() !== 'individual' || title === '') {
    return [];
  }
  return [
    {
      title: clipAtWord(title, 300),
      count: 1,
      personMonths: null,
      inputs: nullable(profile.totalInputs, 100),
      origin: originOf(profile.consultantSource),
      isTeamLeader: false,
      placeOfAssignment: nullable(tor?.places.map((place) => place.place).join('; ') ?? '', 300),
      minimumQualifications: prose(tor?.minimumQualifications ?? '', 4000),
    },
  ];
}

const DAYS_PER_MONTH = 30;

/** `8` `MONTH` → 8; the listing's own column (`"3.2"` months) otherwise. */
function engagementMonths(duration: string, unit: string, row: CsrnRow): number | null {
  const value = parseAmount(duration);
  if (value !== null) {
    const perMonth = /day/iu.test(unit) ? DAYS_PER_MONTH : /week/iu.test(unit) ? 4 : 1;
    return Math.round((value / perMonth) * 10) / 10;
  }
  const listed = parseAmount(row.engagementMonths);
  return listed === null || listed > 1200 ? null : listed;
}

/** ADB separates keywords with commas or semicolons; one the column cut short is left out. */
function keywordsOf(text: string): string[] {
  const words = text
    .split(/[,;\n]/u)
    .map((word) => collapseWhitespace(word))
    .filter((word) => word !== '');
  return cutByColumn(text, CMS_COLUMN_WIDTHS.keywords) ? words.slice(0, -1) : words;
}

function terms(record: CsrnRecord): OpportunityDetails['terms'] {
  const { tor, dataSheet } = record;
  if (tor === null) {
    return null;
  }
  const deliverables = (dataSheet?.deliverables ?? []).map((line) =>
    columnText(line, CMS_COLUMN_WIDTHS.deliverable),
  );
  const outputs = firstNonBlank(tor.tasks, deliverables.join('\n'));
  return {
    expertise: [tor.expertise, tor.expertiseGroup]
      .map((value) => collapseWhitespace(value))
      .filter((value) => value !== '')
      .map((value) => clipAtWord(value, 300)),
    keywords: keywordsOf(tor.keywords)
      .slice(0, 50)
      .map((word) => clipAtWord(word, 200)),
    objective: prose(tor.objective, 40_000),
    scope: prose(tor.scope, 40_000),
    outputs: prose(outputs, 40_000),
  };
}
