import { projectIdSchema } from '@pintell/contracts';

import type { AdvancedPicks } from './advanced-picks';
import type { TenderQuery } from './filters';

/** The upstream project statuses offered as choices; labels come from the `countries` vocabulary. */
export const PROJECT_STATUSES = ['Active', 'Pipeline', 'Closed', 'Dropped'] as const;

/** Filters only the "Advanced filters" panel sets; any of them opens it on arrival. */
export const ADVANCED_KEYS = [
  'countryMatch',
  'sectorMatch',
  'status',
  'eligibility',
  'radar',
  'language',
  'authority',
  'modifiedFrom',
  'publishedFrom',
  'publishedTo',
  'budgetMin',
  'budgetMax',
  'deadlineFrom',
  'deadlineTo',
  'projectId',
  'hasDocuments',
  'hasDeadline',
  'hasProject',
  'projectTeamLead',
  'projectAgency',
  'projectStatus',
  'projectAmountMin',
  'projectAmountMax',
] as const satisfies readonly (keyof TenderQuery)[];

/** Filters the panel shows that the facet sidebar sets too; both write the same parameters. */
export const SHARED_KEYS = [
  'countryGroup',
  'country',
  'sector',
  'category',
  'source',
] as const satisfies readonly (keyof TenderQuery)[];

type PanelKey = (typeof ADVANCED_KEYS)[number] | (typeof SHARED_KEYS)[number];

/** Everything the panel shows, as one change to the list state. */
export type AdvancedPatch = Pick<TenderQuery, PanelKey>;

/**
 * Every filter the panel shows, cleared (its "Reset all"). The search, the
 * view and the groups only the sidebar offers stay as they are.
 */
export const EMPTY_ADVANCED: AdvancedPatch = {
  countryGroup: undefined,
  country: [],
  countryMatch: undefined,
  sector: [],
  sectorMatch: undefined,
  category: [],
  source: [],
  status: [],
  eligibility: undefined,
  radar: undefined,
  language: [],
  authority: [],
  modifiedFrom: undefined,
  publishedFrom: undefined,
  publishedTo: undefined,
  budgetMin: undefined,
  budgetMax: undefined,
  deadlineFrom: undefined,
  deadlineTo: undefined,
  projectId: undefined,
  hasDocuments: undefined,
  hasDeadline: undefined,
  hasProject: undefined,
  projectTeamLead: undefined,
  projectAgency: undefined,
  projectStatus: undefined,
  projectAmountMin: undefined,
  projectAmountMax: undefined,
};

export type AdvancedError = 'range' | 'project' | 'amount';

function isSet(value: TenderQuery[keyof TenderQuery]): boolean {
  return Array.isArray(value) ? value.length > 0 : value !== undefined;
}

/** How many panel-only filters are set: the toggle's badge while the panel is closed. */
export function countAdvancedFilters(query: TenderQuery): number {
  return ADVANCED_KEYS.filter((key) => isSet(query[key])).length;
}

/** Whether any panel-only filter is set, so the panel starts open. */
export function hasAdvancedFilters(query: TenderQuery): boolean {
  return countAdvancedFilters(query) > 0;
}

function text(form: FormData, name: string): string | undefined {
  const value = form.get(name);
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

/** A whole-dollar amount; `null` when something was typed that is not one. */
function amount(form: FormData, name: string): number | undefined | null {
  const value = text(form, name)?.replace(/[\s,]/gu, '');
  if (value === undefined) {
    return undefined;
  }
  return /^\d{1,13}$/u.test(value) ? Number(value) : null;
}

function reversedDates(from: string | undefined, to: string | undefined): boolean {
  return from !== undefined && to !== undefined && to < from;
}

/**
 * The panel as a change to the list state, or the first problem with it. The
 * pickers (lists, eligibility, budget) arrive as `picks`; dates, the project
 * fields and the yes/no boxes are native inputs read from the form. ANY is
 * the default match, so only ALL is written.
 */
export function readAdvancedForm(
  form: FormData,
  picks: AdvancedPicks,
): { ok: true; patch: AdvancedPatch } | { ok: false; error: AdvancedError } {
  const min = amount(form, 'projectAmountMin');
  const max = amount(form, 'projectAmountMax');
  const status = text(form, 'projectStatus');
  const patch: AdvancedPatch = {
    ...picks,
    countryMatch: picks.countryMatch === 'all' ? 'all' : undefined,
    sectorMatch: picks.sectorMatch === 'all' ? 'all' : undefined,
    modifiedFrom: text(form, 'modifiedFrom'),
    publishedFrom: text(form, 'publishedFrom'),
    publishedTo: text(form, 'publishedTo'),
    deadlineFrom: text(form, 'deadlineFrom'),
    deadlineTo: text(form, 'deadlineTo'),
    projectId: text(form, 'projectId'),
    hasDocuments: form.get('hasDocuments') === 'on' ? true : undefined,
    hasDeadline: form.get('hasDeadline') === 'on' ? true : undefined,
    hasProject: form.get('hasProject') === 'on' ? true : undefined,
    projectTeamLead: text(form, 'projectTeamLead'),
    projectAgency: text(form, 'projectAgency'),
    projectStatus: PROJECT_STATUSES.find((value) => value === status),
    projectAmountMin: min ?? undefined,
    projectAmountMax: max ?? undefined,
  };
  if (
    reversedDates(patch.deadlineFrom, patch.deadlineTo) ||
    reversedDates(patch.publishedFrom, patch.publishedTo)
  ) {
    return { ok: false, error: 'range' };
  }
  if (patch.projectId !== undefined && !projectIdSchema.safeParse(patch.projectId).success) {
    return { ok: false, error: 'project' };
  }
  if (min === null || max === null || (min !== undefined && max !== undefined && max < min)) {
    return { ok: false, error: 'amount' };
  }
  return { ok: true, patch };
}
