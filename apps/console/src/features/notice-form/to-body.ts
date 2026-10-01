import { isNumberedSource } from '@pintell/contracts';

import type { NoticeBodyCandidate } from './candidate';
import type { DocumentLinkDraft, NoticeDraft, RowSection } from './draft';
import { prepareOpportunity } from './opportunity-body';
import { dateOrNull, numberReader, readLines, richTextOrNull, textOrNull } from './read-text';

export interface PreparedDraft {
  candidate: NoticeBodyCandidate;
  /** The draft row behind each candidate row, so a problem can be shown on its row. */
  rowKeys: Record<RowSection, string[]>;
  /** Problem keys of numbers that could not be read (sent as null). */
  unreadableNumbers: readonly string[];
}

const blankLink = (row: DocumentLinkDraft) =>
  row.url.trim() === '' && row.title.trim() === '' && row.kind === 'other';

/**
 * Drops blank rows and maps the draft onto the contract's fields: text trimmed (null when
 * empty), numbers read, lists split by line. A value that only belongs with another choice
 * is sent only with it — the funder name with `other`, the bank number with a synced bank,
 * the sub-direction and audience with `consulting` — so a field hidden by that choice
 * cannot block saving.
 */
export function prepareDraft(draft: NoticeDraft): PreparedDraft {
  const numbers = numberReader();
  const links = draft.documentLinks.filter((row) => !blankLink(row));
  const consulting = draft.category === 'consulting';
  const opportunity = prepareOpportunity(draft, numbers);
  return {
    candidate: {
      title: draft.title.trim(),
      country: draft.country.trim(),
      countries: readLines(draft.countries),
      source: draft.source,
      funderName: draft.source === 'other' ? textOrNull(draft.funderName) : null,
      bankNoticeNumber: isNumberedSource(draft.source) ? textOrNull(draft.bankNoticeNumber) : null,
      noticeType: textOrNull(draft.noticeType),
      noticeStatus: textOrNull(draft.noticeStatus),
      noticeLanguage: textOrNull(draft.noticeLanguage),
      opportunityKind: draft.opportunityKind,
      category: draft.category,
      subcategory: consulting ? draft.subcategory : null,
      consultingAudience: consulting ? draft.consultingAudience : null,
      procurementGroup: textOrNull(draft.procurementGroup),
      procurementMethodCode: textOrNull(draft.procurementMethodCode),
      procurementMethodName: textOrNull(draft.procurementMethodName),
      sectors: [...draft.sectors],
      sectorLabels: readLines(draft.sectorLabels),
      noticeDate: dateOrNull(draft.noticeDate),
      submissionDate: dateOrNull(draft.submissionDate),
      deadlineDate: dateOrNull(draft.deadlineDate),
      deadlineTime: textOrNull(draft.deadlineTime),
      deadlineTimeZone: textOrNull(draft.deadlineTimeZone),
      estimatedValue: numbers.read(draft.estimatedValue, 'estimatedValue'),
      currency: textOrNull(draft.currency),
      budgetType: draft.budgetType,
      projectId: textOrNull(draft.projectId),
      projectName: textOrNull(draft.projectName),
      bidReference: textOrNull(draft.bidReference),
      contactName: textOrNull(draft.contactName),
      contactOrganization: textOrNull(draft.contactOrganization),
      contactAddress: textOrNull(draft.contactAddress),
      contactCity: textOrNull(draft.contactCity),
      contactCountry: textOrNull(draft.contactCountry),
      contactPhone: textOrNull(draft.contactPhone),
      contactEmail: textOrNull(draft.contactEmail),
      contactWebUrl: textOrNull(draft.contactWebUrl),
      bodyHtml: richTextOrNull(draft.bodyHtml),
      opportunity: opportunity.candidate,
      documentLinks: links.map((row) => ({
        url: textOrNull(row.url),
        kind: row.kind,
        title: textOrNull(row.title),
      })),
    },
    rowKeys: { documentLinks: links.map((row) => row.key), ...opportunity.rowKeys },
    unreadableNumbers: numbers.unreadable,
  };
}
