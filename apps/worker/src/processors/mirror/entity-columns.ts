import type {
  AwardDetail,
  FxRate,
  ProjectDetail,
  Sanction,
  SyncRun,
  TeamLead,
} from '@ifi/contracts';

import type {
  AwardInsert,
  BidderInsert,
  FxRateInsert,
  ProjectDocumentInsert,
  ProjectInsert,
  SanctionInsert,
  SyncRunInsert,
  TeamLeadInsert,
} from './store.js';

// The feed's projects, people, awards and reference rows as Pintell's columns.
// Each function writes only what the aggregator owns; what Pintell adds on top
// (team-lead e-mails and summaries, supplier websites, sync bookkeeping) is
// never in the returned row, so an upsert cannot overwrite it.

/** A team lead's public profile; e-mail, summary, links and unit are Pintell's enrichment. */
export function teamLeadColumns(lead: TeamLead): TeamLeadInsert {
  return {
    slug: lead.slug,
    name: lead.name,
    title: lead.title,
    bio: lead.bio,
    bankPageUrl: lead.bankPageUrl,
    photoUrl: lead.photoUrl,
  };
}

export interface ProjectColumns {
  readonly row: ProjectInsert;
  readonly documents: ProjectDocumentInsert[];
  readonly teamLeads: TeamLeadInsert[];
  readonly links: { readonly slug: string; readonly position: number }[];
}

/**
 * The project, its documents and its team leads. `fetched_at` is the last
 * successful mirror for Pintell's console too, so it moves with every write;
 * the retry bookkeeping is cleared, since nothing here is retried.
 */
export function projectColumns(project: ProjectDetail, now: Date): ProjectColumns {
  return {
    row: {
      id: project.id,
      source: project.source,
      name: project.name,
      description: project.description,
      country: project.country,
      status: project.status,
      lendingInstrument: project.lendingInstrument,
      implementingAgency: project.implementingAgency,
      sectors: [...project.sectorLabels],
      sectorKeys: [...project.sectors],
      themes: [...project.themes],
      contactEmail: project.contactEmail,
      totalAmountDisplay: project.totalAmountDisplay,
      totalAmountUsd: project.totalAmountUsd,
      commitmentAmountUsd: project.commitmentAmountUsd,
      boardApprovalDate: project.approvalDate,
      closingDate: project.closingDate,
      esrsReportNo: project.esrs?.reportNo ?? null,
      esrsDate: project.esrs?.date ?? null,
      esrsTitle: project.esrs?.title ?? null,
      esrsPdfUrl: project.esrs?.pdfUrl ?? null,
      esrsPageUrl: project.esrs?.pageUrl ?? null,
      documentsCount: project.documentsCount,
      projectUrl: project.projectUrl,
      fetchedAt: now,
      documentsFetchedAt: now,
      lastAttemptAt: now,
      lastError: null,
      errorCount: 0,
      nextRetryAt: null,
    },
    documents: project.documents.map((document) => ({
      id: document.id,
      projectId: project.id,
      title: document.title,
      docType: document.docType,
      docDate: document.docDate,
      url: document.url,
      pdfUrl: document.pdfUrl,
      textUrl: document.textUrl,
      language: document.language,
      fetchedAt: now,
    })),
    teamLeads: project.teamLeads.map(teamLeadColumns),
    links: project.teamLeads.map((lead) => ({ slug: lead.slug, position: lead.position })),
  };
}

/**
 * The award and its bidders; the supplier's website lookup is Pintell's (paid)
 * and stays. Price parts are the feed's when it sends them (World Bank from its
 * award parser 9, validated by the SDK's `awardPricePartsSchema`); a source
 * that sends none clears what a local parse may have stored, rather than leave
 * parts beside prices they no longer describe.
 */
export function awardColumns(award: AwardDetail): {
  readonly row: AwardInsert;
  readonly bidders: BidderInsert[];
} {
  return {
    row: {
      noticeId: award.noticeId,
      awardDate: award.awardDate,
      contractDuration: award.contractDuration,
      currency: award.currency,
      bidOpeningPrice: award.bidOpeningPrice,
      evaluatedPrice: award.evaluatedPrice,
      contractPrice: award.contractPrice,
      priceParts: award.priceParts ?? null,
      supplierName: award.supplierName,
      supplierNameKey: award.supplierNameKey,
      supplierCountry: award.supplierCountry,
      isAnonymous: award.isAnonymous,
      parserVersion: award.parserVersion,
      parsedAt: new Date(award.updatedAt),
    },
    bidders: award.bidders.map((bidder) => ({
      noticeId: award.noticeId,
      role: bidder.role,
      position: bidder.position,
      name: bidder.name,
      nameKey: bidder.nameKey,
      reference: bidder.reference,
      address: bidder.address,
      country: bidder.country,
      price: bidder.price,
      currency: bidder.currency,
      priceParts: bidder.priceParts ?? null,
      rejectionReason: bidder.rejectionReason,
      jvMembers: [...bidder.jvMembers],
    })),
  };
}

export function fxRateColumns(rate: FxRate): FxRateInsert {
  return {
    currency: rate.currency,
    rateDate: rate.date,
    unitsPerUsd: rate.unitsPerUsd,
    source: rate.source,
    fetchedAt: new Date(rate.updatedAt),
  };
}

/** `<currency>:<rate_date>`, the feed's id of an FX rate. */
export function fxRateKey(id: string): { readonly currency: string; readonly date: string } | null {
  const match = /^([A-Z]{3}):(\d{4}-\d{2}-\d{2})$/.exec(id);
  return match?.[1] === undefined || match[2] === undefined
    ? null
    : { currency: match[1], date: match[2] };
}

export function sanctionColumns(sanction: Sanction): SanctionInsert {
  return {
    id: sanction.id,
    source: sanction.source,
    name: sanction.name,
    nameKey: sanction.nameKey,
    aliases: [...sanction.aliases],
    entityKind: sanction.entityKind,
    nationality: sanction.nationality,
    country: sanction.country,
    sanctionedBy: sanction.sanctionedBy,
    practice: sanction.practice,
    fromDate: sanction.fromDate,
    untilDate: sanction.untilDate,
    fetchedAt: new Date(sanction.updatedAt),
  };
}

/**
 * The feed's sync runs fill Pintell's `sync_runs`, so the console's sync
 * health and the public freshness figures keep reading the banks' real syncs
 * once Pintell's own are off. The trigger says where the run happened (older
 * rows say `ifi:` and `origin: 'ifi'`; nothing filters on either).
 */
export function syncRunColumns(run: SyncRun): SyncRunInsert {
  return {
    id: run.id,
    source: run.source,
    trigger: `feed:${run.trigger}`.slice(0, 200),
    status: run.status,
    startedAt: new Date(run.startedAt),
    finishedAt: run.finishedAt === null ? null : new Date(run.finishedAt),
    pagesFetched: run.pagesFetched,
    pagesFailed: run.pagesFailed,
    noticesSeen: run.noticesSeen,
    createdCount: run.createdCount,
    updatedCount: run.updatedCount,
    unchangedCount: run.unchangedCount,
    failedCount: run.failedCount,
    outOfScopeCount: run.outOfScopeCount,
    details: { origin: 'feed' },
  };
}
