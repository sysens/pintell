import { z } from 'zod';

import { httpUrlSchema, isoDateSchema } from '../api/common.js';
import {
  budgetTypeSchema,
  evaluationPartSchema,
  expertOriginSchema,
  personnelAspectSchema,
} from '../enums/opportunity.js';
import { currencyCodeSchema } from '../primitives/money.js';

/*
 * The structured facts of one opportunity, as every bank adapter states them.
 * One schema serves storage (`notices.opportunity`, validated on write and on
 * read) and the wire, so the worker, the API and both front ends read the
 * same shape whichever bank filled it. A fact the bank does not publish is
 * null or an empty list — never guessed.
 */

const nonNegative = z.number().nonnegative();
const percent = z.number().min(0).max(100);

/** A person a bank names for correspondence, as its form prints them. */
export const contactPersonSchema = z.object({
  name: z.string().max(300).nullable(),
  role: z.string().max(300).nullable(),
  organization: z.string().max(500).nullable(),
  address: z.string().max(1000).nullable(),
  phones: z.array(z.string().max(120)).max(10),
  emails: z.array(z.string().max(320)).max(10),
  /** Addresses the bank asks to be copied. */
  ccEmails: z.array(z.string().max(320)).max(10),
});
export type ContactPerson = z.infer<typeof contactPersonSchema>;

/** How and by when a proposal reaches the bank. The deadline itself is the notice's own. */
export const submissionDetailsSchema = z.object({
  /** Where correspondence about the tender goes — the contact a vendor writes to. */
  contact: contactPersonSchema.nullable(),
  format: z.string().max(300).nullable(),
  language: z.string().max(100).nullable(),
  clarificationDeadline: isoDateSchema.nullable(),
  /** The date a proposal must stay valid until. */
  proposalValidity: isoDateSchema.nullable(),
});
export type SubmissionDetails = z.infer<typeof submissionDetailsSchema>;

export const costItemSchema = z.object({
  label: z.string().min(1).max(300),
  description: z.string().max(2000).nullable(),
  amount: nonNegative,
  /** Whether bidders compete on it; null where the bank's table does not split the two. */
  competitive: z.boolean().nullable(),
});
export type CostItem = z.infer<typeof costItemSchema>;

/** The bank's own cost estimate, in the one currency it states it in. */
export const costEstimateSchema = z.object({
  currency: currencyCodeSchema,
  items: z.array(costItemSchema).max(50),
  competitiveSubtotal: nonNegative.nullable(),
  nonCompetitiveSubtotal: nonNegative.nullable(),
  total: nonNegative.nullable(),
  budgetType: budgetTypeSchema.nullable(),
});
export type CostEstimate = z.infer<typeof costEstimateSchema>;

/** One scored line of a technical evaluation. */
export const scoredCriterionSchema = z.object({
  label: z.string().min(1).max(500),
  part: evaluationPartSchema,
  /** The heading the line sits under ("International Consultants"); null at the top level. */
  group: z.string().max(300).nullable(),
  maxPoints: nonNegative.nullable(),
  weightPercent: percent.nullable(),
  /** A minimum the line itself must reach, when the bank sets one per line. */
  passThreshold: nonNegative.nullable(),
  evidenceRequired: z.string().max(2000).nullable(),
});
export type ScoredCriterion = z.infer<typeof scoredCriterionSchema>;

/** How one expert's CV is weighted, per origin (international, national). */
export const personnelWeightSchema = z.object({
  origin: expertOriginSchema,
  aspect: personnelAspectSchema,
  /** The bank's own wording of the aspect. */
  label: z.string().min(1).max(300),
  weightPercent: percent,
});
export type PersonnelWeight = z.infer<typeof personnelWeightSchema>;

export const evaluationSchemeSchema = z.object({
  criteria: z.array(scoredCriterionSchema).max(200),
  totalPoints: nonNegative.nullable(),
  /** The minimum technical score a proposal must reach to be considered. */
  passThreshold: nonNegative.nullable(),
  personnelWeights: z.array(personnelWeightSchema).max(20),
});
export type EvaluationScheme = z.infer<typeof evaluationSchemeSchema>;

/** A key expert position the bank's own form lists. */
export const keyPositionSchema = z.object({
  title: z.string().min(1).max(300),
  count: z.number().int().min(1).max(100),
  personMonths: nonNegative.nullable(),
  /** The input as printed when it is not in person-months ("160 Working Days"). */
  inputs: z.string().max(100).nullable(),
  origin: expertOriginSchema.nullable(),
  isTeamLeader: z.boolean(),
  placeOfAssignment: z.string().max(300).nullable(),
  minimumQualifications: z.string().max(4000).nullable(),
});
export type KeyPosition = z.infer<typeof keyPositionSchema>;

/**
 * Where a vendor responds. `portal`: the bank's own system; `deepLink` says
 * whether `url` opens this very opportunity or only the portal, in which case
 * `reference` is what to look it up by.
 */
export const applyChannelSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('portal'),
    url: httpUrlSchema,
    deepLink: z.boolean(),
    reference: z.string().max(200).nullable(),
  }),
  z.object({ kind: z.literal('email'), email: z.string().min(3).max(320) }),
  z.object({ kind: z.literal('none') }),
]);
export type ApplyChannel = z.infer<typeof applyChannelSchema>;

export const eligibilitySchema = z.object({
  /** Whether firms and experts from outside the bank's member countries may take part. */
  openToNonMemberCountries: z.boolean().nullable(),
  /** Who may be nominated as personnel, in the bank's words. */
  personnelCountries: z.string().max(1000).nullable(),
  /** Countries whose nationals may apply as national consultants. */
  nationalCountries: z.array(z.string().max(200)).max(100),
});
export type Eligibility = z.infer<typeof eligibilitySchema>;

/** The Terms of Reference as the bank's form summarises them. */
export const termsSummarySchema = z.object({
  expertise: z.array(z.string().max(300)).max(30),
  keywords: z.array(z.string().max(200)).max(50),
  objective: z.string().max(40_000).nullable(),
  scope: z.string().max(40_000).nullable(),
  outputs: z.string().max(40_000).nullable(),
});
export type TermsSummary = z.infer<typeof termsSummarySchema>;

export const opportunityDetailsSchema = z.object({
  submission: submissionDetailsSchema,
  costEstimate: costEstimateSchema.nullable(),
  evaluation: evaluationSchemeSchema.nullable(),
  positions: z.array(keyPositionSchema).max(200),
  applyChannel: applyChannelSchema,
  engagementMonths: nonNegative.max(1200).nullable(),
  contractType: z.string().max(200).nullable(),
  eligibility: eligibilitySchema,
  terms: termsSummarySchema.nullable(),
});
export type OpportunityDetails = z.infer<typeof opportunityDetailsSchema>;
