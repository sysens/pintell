import { z } from 'zod';

import {
  extractionLayerSchema,
  extractionRunStatusSchema,
  groundingSchema,
} from '../../enums/compliance.js';
import { bidderRoleSchema, emailSourceSchema } from '../../enums/tenders.js';
import {
  httpUrlSchema,
  idSchema,
  isoDateSchema,
  isoDateTimeSchema,
  localizedTextSchema,
} from '../common.js';
import { esrsSummarySchema } from '../tenders/projects.js';

/*
 * Stored records the explorer shows read-only beside a notice or a project
 * (legacy Django admin: ExtractionRun, TenderExpertPosition, ContractAward,
 * ProjectProfile, TeamLeadProfile). Values are sent as stored — a currency
 * printed by name, a country as upstream spells it — because operators read
 * these to check what the pipeline wrote, not to compare figures.
 */

const countSchema = z.number().int().nonnegative();

/** One pass of the extraction stack over the notice, with what it cost and produced. */
export const consoleExtractionRunSchema = z.object({
  id: idSchema,
  layers: z.array(extractionLayerSchema),
  status: extractionRunStatusSchema,
  /** Null when no model was involved (the rule layer alone). */
  model: z.string().nullable(),
  promptVersion: z.string().nullable(),
  inputTokens: countSchema,
  outputTokens: countSchema,
  cacheReadTokens: countSchema,
  cacheWriteTokens: countSchema,
  costUsd: z.number().nonnegative(),
  durationMs: countSchema.nullable(),
  error: z.string().nullable(),
  /** The document the run read, when it read one. */
  documentId: idSchema.nullable(),
  /** Set when the run read an organization's private upload. */
  ownerOrganizationId: idSchema.nullable(),
  requirements: countSchema,
  expertPositions: countSchema,
  startedAt: isoDateTimeSchema,
  /** Null while the run is still going, or when it never recorded its end. */
  finishedAt: isoDateTimeSchema.nullable(),
});
export type ConsoleExtractionRun = z.infer<typeof consoleExtractionRunSchema>;

/**
 * `GET /v1/console/explorer/notices/:id/runs` — every run over the notice,
 * newest first (capped), private uploads included and marked. Needs the
 * `compliance` module besides `explorer`: it shows model spend.
 */
export const explorerNoticeRunsSchema = z.object({
  items: z.array(consoleExtractionRunSchema),
  /** More runs exist than the cap returned. */
  truncated: z.boolean(),
});
export type ExplorerNoticeRuns = z.infer<typeof explorerNoticeRunsSchema>;

/** An expert position the tender names, as extraction read it. */
export const consoleExpertPositionSchema = z.object({
  id: idSchema,
  /** As the document names it. */
  title: z.string(),
  /** The directory role it was filed under; null when the taxonomy could not file it. */
  role: z.object({ slug: z.string(), names: localizedTextSchema }).nullable(),
  count: z.number().int().positive(),
  isMandatory: z.boolean(),
  layer: extractionLayerSchema,
  grounding: groundingSchema,
  evidenceQuote: z.string(),
  sourceDocumentId: idSchema.nullable(),
  ownerOrganizationId: idSchema.nullable(),
  runId: idSchema.nullable(),
  createdAt: isoDateTimeSchema,
});
export type ConsoleExpertPosition = z.infer<typeof consoleExpertPositionSchema>;

/** One bidder in one role on the award, in published order. */
export const consoleAwardBidderSchema = z.object({
  role: bidderRoleSchema,
  position: countSchema,
  name: z.string(),
  /** Upstream registry id printed after the name. */
  reference: z.string().nullable(),
  address: z.string().nullable(),
  country: z.string().nullable(),
  price: z.number().nullable(),
  /** As printed: an ISO code or a currency's name. */
  currency: z.string().nullable(),
  rejectionReason: z.string().nullable(),
  jvMembers: z.array(z.string()),
});
export type ConsoleAwardBidder = z.infer<typeof consoleAwardBidderSchema>;

/** The award parsed out of a contract award notice. Prices are in `currency`. */
export const consoleNoticeAwardSchema = z.object({
  awardDate: isoDateSchema.nullable(),
  contractDuration: z.string().nullable(),
  currency: z.string().nullable(),
  bidOpeningPrice: z.number().nullable(),
  evaluatedPrice: z.number().nullable(),
  contractPrice: z.number().nullable(),
  supplierName: z.string().nullable(),
  supplierCountry: z.string().nullable(),
  supplierWebsite: httpUrlSchema.nullable(),
  supplierWebsiteSource: z.string().nullable(),
  supplierWebsiteCheckedAt: isoDateTimeSchema.nullable(),
  /** Upstream names no awardee ("Individual Consultant"); the supplier stays empty. */
  isAnonymous: z.boolean(),
  parserVersion: countSchema,
  parsedAt: isoDateTimeSchema,
  /** Awarded, evaluated and rejected bidders, each role in published order. */
  bidders: z.array(consoleAwardBidderSchema),
});
export type ConsoleNoticeAward = z.infer<typeof consoleNoticeAwardSchema>;

/** The mirrored project row with its fetch bookkeeping (legacy ProjectProfile). */
export const consoleProjectProfileSchema = z.object({
  status: z.string().nullable(),
  lendingInstrument: z.string().nullable(),
  implementingAgency: z.string().nullable(),
  /** Upstream `teamleadname` as published. */
  teamLeadRaw: z.string().nullable(),
  sectors: z.array(z.string()),
  themes: z.array(z.string()),
  /** As upstream formats it ("20,000,000"). */
  totalAmountDisplay: z.string().nullable(),
  totalAmountUsd: z.number().nullable(),
  commitmentAmountUsd: z.number().nullable(),
  boardApprovalDate: isoDateSchema.nullable(),
  closingDate: isoDateSchema.nullable(),
  esrs: esrsSummarySchema.nullable(),
  documentsCount: countSchema,
  projectUrl: httpUrlSchema.nullable(),
  /** Last successful mirror; null when it never succeeded. */
  fetchedAt: isoDateTimeSchema.nullable(),
  documentsFetchedAt: isoDateTimeSchema.nullable(),
  lastAttemptAt: isoDateTimeSchema.nullable(),
  lastError: z.string().nullable(),
  /** Consecutive failures; reset by the first clean sync. */
  errorCount: countSchema,
  nextRetryAt: isoDateTimeSchema.nullable(),
});
export type ConsoleProjectProfile = z.infer<typeof consoleProjectProfileSchema>;

/**
 * A World Bank team lead of the project (legacy TeamLeadProfile). A `pattern`
 * address is derived from the Bank's staff format and never confirmed; only a
 * `verified` one was seen published.
 */
export const consoleTeamLeadSchema = z.object({
  slug: z.string(),
  name: z.string(),
  title: z.string().nullable(),
  unit: z.string().nullable(),
  dutyStation: z.string().nullable(),
  email: z.string().max(320).nullable(),
  emailSource: emailSourceSchema.nullable(),
  emailConfidence: z.number().min(0).max(1).nullable(),
  profileUrl: httpUrlSchema.nullable(),
  bankPageUrl: httpUrlSchema.nullable(),
  bankPageCheckedAt: isoDateTimeSchema.nullable(),
  /** Last enrichment pass; null when the lead was never looked up. */
  enrichedAt: isoDateTimeSchema.nullable(),
});
export type ConsoleTeamLead = z.infer<typeof consoleTeamLeadSchema>;
