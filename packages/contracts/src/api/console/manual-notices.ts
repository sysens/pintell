import { z } from 'zod';

import { documentKindSchema } from '../../enums/documents.js';
import { budgetTypeSchema, opportunityKindSchema, sectorSchema } from '../../enums/opportunity.js';
import {
  consultingAudienceSchema,
  consultingSubcategorySchema,
  isSyncedSource,
  noticeSourceSchema,
  tenderCategorySchema,
} from '../../enums/tenders.js';
import { opportunityDetailsSchema } from '../../opportunity/details.js';
import { currencyCodeSchema } from '../../primitives/money.js';
import { countrySchema, httpUrlSchema, isoDateSchema, projectIdSchema } from '../common.js';

/*
 * A notice an operator enters by hand (`POST /v1/console/notices`, and
 * `PUT /v1/console/notices/:id` for one entered that way). Title and country
 * are required; every other column of the notice model is optional, with the
 * widths the adapters cut upstream values to, so a hand-entered notice fits
 * wherever a mirrored one does.
 */

function optionalText(max: number) {
  return z.string().trim().min(1).max(max).nullable().default(null);
}
const optionalDate = isoDateSchema.nullable().default(null);

/** Amounts stay below this: `numeric(18,2)` holds sixteen integer digits. */
export const MAX_NOTICE_AMOUNT = 1e16;

/** The published local clock, `HH:MM` on a 24-hour clock. */
export const localClockSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/u, 'Expected HH:MM');

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** An IANA time zone this runtime knows (`Asia/Tashkent`, `UTC`). */
export const timeZoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine(isTimeZone, { message: 'Expected an IANA time zone' });

/** A document the notice links to, fetched and read by the harvest like a mirrored link. */
export const manualNoticeDocumentLinkSchema = z.object({
  url: httpUrlSchema,
  kind: documentKindSchema.default('other'),
  title: optionalText(300),
});
export type ManualNoticeDocumentLink = z.infer<typeof manualNoticeDocumentLinkSchema>;

/** Every notice column an operator fills; what a saved manual notice reads back as. */
export const manualNoticeFieldsSchema = z.object({
  // Basics
  title: z.string().trim().min(1).max(1000),
  /** The primary country, shown to readers. */
  country: countrySchema,
  /** Further countries the notice covers; the primary one is added when missing. */
  countries: z.array(countrySchema).max(50).default([]),
  /** The funder; `other` for one Pintell does not sync, named by `funderName`. */
  source: noticeSourceSchema.default('other'),
  funderName: optionalText(200),
  noticeType: optionalText(255),
  noticeStatus: optionalText(64),
  noticeLanguage: optionalText(64),
  opportunityKind: opportunityKindSchema.default('current'),
  /** `unknown` leaves the direction to the classifier; any other value is the operator's label. */
  category: tenderCategorySchema.default('unknown'),
  subcategory: consultingSubcategorySchema.nullable().default(null),
  consultingAudience: consultingAudienceSchema.nullable().default(null),
  procurementGroup: optionalText(32),
  procurementMethodCode: optionalText(32),
  procurementMethodName: optionalText(255),
  sectors: z.array(sectorSchema).max(13).default([]),
  /** The funder's own sector wording, kept beside the Pintell keys. */
  sectorLabels: z.array(z.string().trim().min(1).max(200)).max(30).default([]),
  // Dates and deadline
  noticeDate: optionalDate,
  submissionDate: optionalDate,
  deadlineDate: optionalDate,
  deadlineTime: localClockSchema.nullable().default(null),
  /** The zone the deadline clock is read in; without it the funder's or the country's zone is used. */
  deadlineTimeZone: timeZoneSchema.nullable().default(null),
  // Budget
  estimatedValue: z.number().nonnegative().lt(MAX_NOTICE_AMOUNT).nullable().default(null),
  currency: currencyCodeSchema.nullable().default(null),
  budgetType: budgetTypeSchema.nullable().default(null),
  // Project
  projectId: projectIdSchema.nullable().default(null),
  projectName: optionalText(1000),
  bidReference: optionalText(255),
  // Contracting authority and contact
  contactName: optionalText(255),
  contactOrganization: optionalText(512),
  contactAddress: optionalText(1000),
  contactCity: optionalText(255),
  contactCountry: optionalText(255),
  contactPhone: optionalText(128),
  contactEmail: optionalText(320),
  contactWebUrl: httpUrlSchema.max(512).nullable().default(null),
  /** Rich text; sanitised with the notice-body allow-list before storage. */
  bodyHtml: optionalText(100_000),
  /** Submission, cost estimate, evaluation, key positions, how to apply, eligibility, ToR summary. */
  opportunity: opportunityDetailsSchema.nullable().default(null),
});
export type ManualNoticeFields = z.infer<typeof manualNoticeFieldsSchema>;

interface CrossFieldValues {
  readonly source: ManualNoticeFields['source'];
  readonly funderName: string | null;
  readonly category: ManualNoticeFields['category'];
  readonly subcategory: string | null;
  readonly consultingAudience: string | null;
  readonly deadlineDate: string | null;
  readonly deadlineTime: string | null;
  readonly deadlineTimeZone: string | null;
  readonly estimatedValue: number | null;
  readonly currency: string | null;
  readonly bankNoticeNumber: string | null;
}

/** The rules between fields, each reported on the field an operator has to change. */
function checkCrossFields(values: CrossFieldValues, context: z.RefinementCtx): void {
  const issue = (path: string, message: string) => {
    context.addIssue({ code: 'custom', path: [path], message });
  };
  if (values.funderName !== null && values.source !== 'other') {
    issue('funderName', 'A funder name is only given when the funder is `other`');
  }
  if (values.bankNoticeNumber !== null && !isSyncedSource(values.source)) {
    issue('bankNoticeNumber', 'A bank notice number needs one of the synced banks as funder');
  }
  if (values.category !== 'consulting') {
    if (values.subcategory !== null) {
      issue('subcategory', 'A sub-direction is only set on consulting notices');
    }
    if (values.consultingAudience !== null) {
      issue('consultingAudience', 'An audience is only set on consulting notices');
    }
  }
  if (
    values.deadlineDate === null &&
    (values.deadlineTime !== null || values.deadlineTimeZone !== null)
  ) {
    issue('deadlineDate', 'A deadline time needs its date');
  }
  if ((values.estimatedValue === null) !== (values.currency === null)) {
    issue(
      values.currency === null ? 'currency' : 'estimatedValue',
      'Amount and currency go together',
    );
  }
}

/**
 * The create and update body. `bankNoticeNumber` is the funder's own number
 * for a notice of a synced bank: the notice then takes the id that bank's
 * sync writes (`noticeIdForBankNumber`), and a later sync updates it.
 */
export const manualNoticeInputSchema = manualNoticeFieldsSchema
  .extend({
    bankNoticeNumber: optionalText(64),
    /** Links to add; a link already held for the notice is kept once. */
    documentLinks: z.array(manualNoticeDocumentLinkSchema).max(50).default([]),
  })
  .superRefine(checkCrossFields);
export type ManualNoticeInput = z.infer<typeof manualNoticeInputSchema>;
export type ManualNoticeInputDraft = z.input<typeof manualNoticeInputSchema>;
