import { z } from 'zod';

import {
  bidderRoleSchema,
  consultingSubcategorySchema,
  tenderCategorySchema,
} from '../../enums/tenders.js';
import { moneySchema } from '../../primitives/money.js';
import { pageQuerySchema, pageSchema } from '../../primitives/pagination.js';
import {
  countryGroupSchema,
  countrySchema,
  httpUrlSchema,
  isoDateSchema,
  noticeIdSchema,
  projectIdSchema,
  searchTextSchema,
  slugSchema,
} from '../common.js';
import { citationSchema } from '../search/search.js';

/** One company on a contract award notice, in one of the three roles. */
export const awardBidderSchema = z.object({
  name: z.string(),
  country: countrySchema.nullable(),
  /** Roster page of this company; null when the name could not be keyed. */
  companySlug: slugSchema.nullable(),
  /** Enriched for awarded bidders only; nobody else is looked up. */
  website: httpUrlSchema.nullable(),
  websiteSource: z.string().nullable(),
  /** Members when the bidder is a joint venture, published order. */
  jvMembers: z.array(z.string()),
  bidPrice: moneySchema.nullable(),
  evaluatedPrice: moneySchema.nullable(),
  /** Rejected bidders: the published reason, when there is one. */
  reason: z.string().nullable(),
});
export type AwardBidder = z.infer<typeof awardBidderSchema>;

/**
 * The three bidder lists of an award notice, kept apart: losing on price and
 * being ruled non-responsive are different facts about a competitor.
 */
export const awardBiddersSchema = z.object({
  awarded: z.array(awardBidderSchema),
  evaluated: z.array(awardBidderSchema),
  rejected: z.array(awardBidderSchema),
});
export type AwardBidders = z.infer<typeof awardBiddersSchema>;

/** The award block of a contract award notice, once its body has been parsed. */
export const tenderAwardSchema = z.object({
  awardDate: isoDateSchema.nullable(),
  contractPrice: moneySchema.nullable(),
  contractDuration: z.string().nullable(),
  bidders: awardBiddersSchema,
});
export type TenderAward = z.infer<typeof tenderAwardSchema>;

/** `GET /v1/awards` */
export const awardListQuerySchema = pageQuerySchema.extend({
  /** Matches bidder names and the notice title. */
  q: searchTextSchema.optional(),
  country: countrySchema.optional(),
  countryGroup: countryGroupSchema.optional(),
  category: tenderCategorySchema.optional(),
  subcategory: consultingSubcategorySchema.optional(),
  /** Only awards where a bidder matching `q` held this role (all bidders without `q`). */
  role: bidderRoleSchema.optional(),
  /** Only the awards of this project (the radar report's awards sheet). */
  projectId: projectIdSchema.optional(),
});
export type AwardListQuery = z.infer<typeof awardListQuerySchema>;

/** One finished contract: who won, and who else was in the room. */
export const awardFeedItemSchema = z.object({
  noticeId: noticeIdSchema,
  title: z.string(),
  countries: z.array(countrySchema),
  category: tenderCategorySchema,
  subcategory: consultingSubcategorySchema.nullable(),
  projectId: projectIdSchema.nullable(),
  projectName: z.string().nullable(),
  /**
   * The upstream page, so a claim about someone else's business can be checked;
   * null for a notice entered by hand with no published page.
   */
  sourceUrl: httpUrlSchema.nullable(),
  awardDate: isoDateSchema.nullable(),
  contractPrice: moneySchema.nullable(),
  contractDuration: z.string().nullable(),
  bidders: awardBiddersSchema,
});
export type AwardFeedItem = z.infer<typeof awardFeedItemSchema>;

export const awardListResponseSchema = pageSchema(awardFeedItemSchema);
export type AwardListResponse = z.infer<typeof awardListResponseSchema>;

/** `GET /v1/tenders/:id/similar-awards` */
export const similarAwardsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(20).default(10),
});
export type SimilarAwardsQuery = z.infer<typeof similarAwardsQuerySchema>;

/**
 * An award retrieved by meaning. `matchPassage` is the sentence the match was
 * made on and always travels with `matchScore`: a similarity figure alone is
 * not something a reader can check, the sentence is.
 */
export const similarAwardSchema = awardFeedItemSchema.extend({
  /** 0–1 similarity; only comparable within one response. */
  matchScore: z.number().min(0).max(1),
  matchPassage: z.string().min(1),
  /**
   * Where `matchPassage` sits in the award notice, for the citation dock. Null
   * when the passage can no longer be located exactly (the notice was
   * re-indexed since the match was computed): the sentence is still shown,
   * but a highlight is never guessed.
   */
  matchCitation: citationSchema.nullable(),
});
export type SimilarAward = z.infer<typeof similarAwardSchema>;

export const similarAwardsResponseSchema = z.object({
  items: z.array(similarAwardSchema),
});
export type SimilarAwardsResponse = z.infer<typeof similarAwardsResponseSchema>;
