import type { AwardBidder, AwardBidders, AwardFeedItem, TenderAward } from '@pintell/contracts';
import { companySlug } from '@pintell/domain/tenders';

import { noticeTitle } from '../catalog/notice-list.js';
import { noticeSourceUrl } from '../catalog/source-urls.js';
import {
  countryList,
  countryOrNull,
  httpUrlOrNull,
  isoDateOrNull,
  moneyOrNull,
  projectIdOrNull,
  slugOrNull,
  textOrNull,
} from '../catalog/wire.js';
import type { AwardRecord, BidderRecord } from './awards.repository.js';

/** Bidder rows grouped by award, keeping their published order. */
export function groupByNotice(rows: readonly BidderRecord[]): Map<string, BidderRecord[]> {
  const grouped = new Map<string, BidderRecord[]>();
  for (const row of rows) {
    const list = grouped.get(row.noticeId);
    if (list === undefined) {
      grouped.set(row.noticeId, [row]);
    } else {
      list.push(row);
    }
  }
  return grouped;
}

/**
 * One bidder as the contract shows it. The website enrichment writes to the
 * award's winner columns only, so only the awarded lead whose key is the
 * winner's carries a website; nobody else was ever looked up. A bidder row
 * holds one price — the most final the notice printed — sent as the bid.
 */
function toBidder(award: AwardRecord, row: BidderRecord): AwardBidder {
  const isWinner = row.role === 'awarded' && row.nameKey === award.supplierNameKey;
  return {
    name: row.name,
    country: countryOrNull(row.country),
    companySlug: slugOrNull(companySlug(row.name)),
    website: isWinner ? httpUrlOrNull(award.supplierWebsite) : null,
    websiteSource: isWinner ? textOrNull(award.supplierWebsiteSource, 200) : null,
    jvMembers: row.jvMembers.filter((member) => member.trim() !== ''),
    bidPrice: moneyOrNull(row.price, row.currency ?? award.currency),
    evaluatedPrice: isWinner ? moneyOrNull(award.evaluatedPrice, award.currency) : null,
    reason: row.role === 'rejected' ? textOrNull(row.rejectionReason) : null,
  };
}

/** The three lists kept apart: losing on price and being non-responsive are different facts. */
export function toAwardBidders(award: AwardRecord, rows: readonly BidderRecord[]): AwardBidders {
  const bidders: AwardBidders = { awarded: [], evaluated: [], rejected: [] };
  for (const row of rows) {
    bidders[row.role].push(toBidder(award, row));
  }
  return bidders;
}

export function toTenderAward(award: AwardRecord, rows: readonly BidderRecord[]): TenderAward {
  return {
    awardDate: isoDateOrNull(award.awardDate),
    contractPrice: moneyOrNull(award.contractPrice, award.currency),
    contractDuration: textOrNull(award.contractDuration),
    bidders: toAwardBidders(award, rows),
  };
}

export function toAwardFeedItem(award: AwardRecord, rows: readonly BidderRecord[]): AwardFeedItem {
  return {
    noticeId: award.noticeId,
    title: noticeTitle({ id: award.noticeId, title: award.title, projectName: award.projectName }),
    countries: countryList(award.country, award.countries),
    category: award.category,
    subcategory: award.category === 'consulting' ? award.subcategory : null,
    projectId: projectIdOrNull(award.projectId),
    projectName: award.projectName,
    sourceUrl: noticeSourceUrl(award.source, award.noticeId, award.contactWebUrl),
    ...toTenderAward(award, rows),
  };
}
