import type {
  ContactGroup,
  ContactPerson,
  OpportunityDetails,
  OpportunityKind,
  TenderDetail,
  TenderRequirements,
  TermsSummary,
} from '@pintell/contracts';

import { contactTiers } from './contact-tiers';
import { tenderTimeline, type TenderTimelineView } from './detail-view';
import { evaluationView, type EvaluationView } from './evaluation-view';
import type { MemberPanels } from './member-panels';
import {
  OPPORTUNITY_BLOCKS,
  type DetailViewer,
  type OpportunityBlockId,
} from './opportunity-blocks';
import {
  costView,
  documentGroups,
  keyExpertRows,
  requirementsFrom,
  type CostView,
  type DocumentGroup,
  type ExpertRow,
  type RequirementGroupView,
} from './opportunity-rows';
import { radarView, type RadarView } from './radar-view';

/** A named contact a vendor can actually reach. */
export function hasContact(contact: ContactPerson | null): contact is ContactPerson {
  return contact !== null && (contact.emails.length > 0 || contact.phones.length > 0);
}

/** Whether the bank's form says anything about how to submit or who may. */
function statesSubmission(opportunity: OpportunityDetails): boolean {
  const { submission, eligibility, applyChannel } = opportunity;
  return (
    hasContact(submission.contact) ||
    applyChannel.kind !== 'none' ||
    [
      submission.format,
      submission.language,
      submission.clarificationDeadline,
      submission.proposalValidity,
      eligibility.openToNonMemberCountries,
      eligibility.personnelCountries,
    ].some((value) => value !== null) ||
    eligibility.nationalCountries.length > 0
  );
}

export interface SubmissionView {
  timeline: TenderTimelineView | null;
  /** The opportunity, when its form states anything about submitting. */
  opportunity: OpportunityDetails | null;
}

/** What the submission block shows; null when it has nothing. */
export function submissionView(tender: TenderDetail, today: string): SubmissionView | null {
  const full = tender.access === 'full' ? tender : null;
  const stated = full?.opportunity ?? null;
  const opportunity = stated !== null && statesSubmission(stated) ? stated : null;
  const timeline = tenderTimeline({
    stage: tender.stage,
    publishedOn: tender.publishedOn,
    clarificationDate: opportunity?.submission.clarificationDeadline ?? null,
    deadlineDate: tender.deadline?.date ?? null,
    awardDate: full?.award?.awardDate ?? null,
    today,
  });
  return timeline === null && opportunity === null ? null : { timeline, opportunity };
}

/** The bank's summary of the Terms of Reference, when it says anything. */
export function statedTerms(terms: TermsSummary | null): TermsSummary | null {
  if (terms === null) {
    return null;
  }
  const says =
    terms.objective !== null ||
    terms.scope !== null ||
    terms.outputs !== null ||
    terms.expertise.length > 0 ||
    terms.keywords.length > 0;
  return says ? terms : null;
}

export interface ComplianceParts {
  notice: RequirementGroupView[];
  tor: RequirementGroupView[];
  /** The ToR block speaks even when empty: to say that no ToR is held. */
  torBlock: boolean;
}

/**
 * The requirements split into what the notice asks and what the ToR asks.
 * Without a ToR file the ToR block still speaks: to say that none is held, or
 * that the bank's own form carries it — except on a forecast that asks for
 * nothing yet, where no ToR is expected at all.
 */
export function complianceParts(
  requirements: TenderRequirements | null,
  kind: OpportunityKind,
): ComplianceParts {
  if (requirements === null) {
    return { notice: [], tor: [], torBlock: false };
  }
  const notice = requirementsFrom(requirements, 'notice');
  const tor = requirementsFrom(requirements, 'tor');
  const torNote =
    requirements.torSource !== 'document' && (kind === 'current' || notice.length > 0);
  return { notice, tor, torBlock: tor.length > 0 || torNote };
}

/** The documents held for the tender — public ones and the viewer's own uploads — by role. */
function heldDocuments(panels: MemberPanels | null): DocumentGroup[] {
  const documents = panels?.documents ?? null;
  return documents === null ? [] : documentGroups([...documents.mirrored, ...documents.uploads]);
}

/** Everything the opportunity page draws, and which of its blocks have something to show. */
export interface OpportunityView {
  submission: SubmissionView | null;
  terms: TermsSummary | null;
  compliance: ComplianceParts;
  evaluation: EvaluationView | null;
  experts: ExpertRow[];
  cost: CostView | null;
  documents: DocumentGroup[];
  contacts: ContactGroup[];
  /** The risk radar; null when it does not cover the notice. */
  radar: RadarView | null;
  present: ReadonlySet<OpportunityBlockId>;
}

/**
 * The page's content from the tender and the member panels. A block whose
 * data is missing is absent, never drawn empty; the same model serves every
 * bank, so nothing here depends on which bank published the notice.
 */
export function opportunityView(
  tender: TenderDetail,
  panels: MemberPanels | null,
  viewer: DetailViewer,
  today: string,
): OpportunityView {
  const full = tender.access === 'full' ? tender : null;
  const opportunity = full?.opportunity ?? null;
  const view = {
    submission: submissionView(tender, today),
    terms: statedTerms(opportunity?.terms ?? null),
    compliance: complianceParts(panels?.requirements ?? null, tender.kind),
    evaluation: evaluationView(
      opportunity?.evaluation ?? null,
      panels?.summary?.evaluationCriteria ?? [],
    ),
    experts: keyExpertRows(opportunity?.positions ?? [], panels?.experts?.positions ?? []),
    cost: costView(opportunity?.costEstimate ?? null),
    documents: heldDocuments(panels),
    contacts: contactTiers(full?.contacts ?? []),
    radar: radarView(panels?.radar ?? null, today),
  };
  const scope = viewer === 'member' ? view.terms !== null : tender.excerpt !== null;
  const flags: Readonly<Record<OpportunityBlockId, boolean>> = {
    'key-facts': true,
    submission: view.submission !== null,
    scope,
    'compliance-notice': view.compliance.notice.length > 0,
    'compliance-tor': view.compliance.torBlock,
    evaluation: view.evaluation !== null,
    'key-experts': view.experts.length > 0,
    'cost-estimate': view.cost !== null,
    award: (full?.award ?? null) !== null,
    radar: view.radar !== null,
    documents: view.documents.length > 0 || (full !== null && full.tor.state !== 'none'),
    contacts: view.contacts.length > 0,
    project: full !== null && (full.project !== null || tender.projectId !== null),
    workspace: true,
    'original-notice': full !== null && full.bodyHtml.trim() !== '',
  };
  return { ...view, present: new Set(OPPORTUNITY_BLOCKS.filter((block) => flags[block])) };
}
