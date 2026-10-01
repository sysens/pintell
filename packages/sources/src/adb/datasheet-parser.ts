import { z } from 'zod';

import { type HtmlDocument, textOf } from '../html/dom.js';
import { idText, idsStartingWith, isTicked } from './oa-fields.js';

const agencyContactSchema = z.object({
  name: z.string(),
  designation: z.string(),
  organization: z.string(),
  address: z.string(),
  country: z.string(),
  /** As printed: `"Phone: +63 2 8632 4784 Fax: (63-2)741-7961; (63-2)632-6816"`. */
  phone: z.string(),
  /** As printed: `"Email: officer@example.org"`. */
  email: z.string(),
});

/**
 * The Data Sheet tab of a request for proposals: the reference-numbered terms
 * of the procurement. The schema doubles as the raw-payload shape.
 */
export const csrnDataSheetSchema = z.object({
  selectionMethod: z.string(),
  applicablePolicies: z.array(z.string()),
  executingAgencyContact: agencyContactSchema.nullable(),
  counterpartSupport: z.array(z.string()),
  counterpartDetails: z.string(),
  /** `applicable`, `not applicable`, or blank. */
  fairCompetition: z.string(),
  eligibleCountriesForPersonnel: z.string(),
  proposalValidity: z.string(),
  /** Who correspondence concerning the RFP is sent to — the contact for a vendor. */
  correspondenceName: z.string(),
  clarificationDeadline: z.string(),
  financialProposalItems: z.string(),
  contractType: z.string(),
  deliverables: z.array(z.string()),
  provisionalSums: z.array(z.object({ label: z.string(), amount: z.string() })),
  contingency: z.string(),
  maximumBudget: z.string(),
  proposalDeadline: z.string(),
  minimumTechnicalScore: z.string(),
  expectedNegotiationDate: z.string(),
  expectedCommencementDate: z.string(),
});
export type CsrnDataSheet = z.infer<typeof csrnDataSheetSchema>;
export type CsrnAgencyContact = z.infer<typeof agencyContactSchema>;

/** The data sheet's single-value rows by element id. */
const TEXT_ROWS = {
  selectionMethod: 'mcSelectionMethodStd',
  eligibleCountriesForPersonnel: 'mcEligCountriesPersonnel',
  proposalValidity: 'validityOfProposalDateStd',
  correspondenceName: 'CorrespondenceNameStd',
  clarificationDeadline: 'requestForClarificationsDataStd',
  financialProposalItems: 'financialProposalDataStd',
  contractType: 'mcContractTypeStd',
  contingency: 'contingencyDataStd',
  maximumBudget: 'servicesAssignmentDataStd',
  proposalDeadline: 'proposalSubmissionDateStd',
  minimumTechnicalScore: 'minimumScoreTextInputStd',
  expectedNegotiationDate: 'contractNegotiationDateStd',
  expectedCommencementDate: 'consultingServicesDateStd',
} as const;

const POLICIES = ['mrbApplicableGuidelinesAdbPolicy', 'mrbApplicableGuidelinesConsGuide'];
const COUNTERPART_SUPPORT = [
  'counterpartStaffStd',
  'accessToMeetingFacilitiesStd',
  'officeAccomodationStd',
  'accessToDataInformationStd',
  'localTransportStd',
  'othersStd',
];

/** Parses the Data Sheet tab, or null when the page is not one. */
export function parseCsrnDataSheet(page: HtmlDocument): CsrnDataSheet | null {
  if (page.byId('DATASHEET') === undefined) {
    return null;
  }
  const text = (field: keyof typeof TEXT_ROWS): string => idText(page, TEXT_ROWS[field]);
  const ticked = (ids: readonly string[]): string[] =>
    ids.filter((id) => isTicked(page, id) === true).map((id) => idText(page, id));
  const fairCompetition =
    isTicked(page, 'mrbFairCompetitionA') === true
      ? 'applicable'
      : isTicked(page, 'mrbFairCompetitionNA') === true
        ? 'not applicable'
        : '';
  return {
    selectionMethod: text('selectionMethod'),
    applicablePolicies: ticked(POLICIES),
    executingAgencyContact: agencyContact(page),
    counterpartSupport: ticked(COUNTERPART_SUPPORT),
    counterpartDetails: textOf(page.byId('rlOthersRdStd')),
    fairCompetition,
    eligibleCountriesForPersonnel: text('eligibleCountriesForPersonnel'),
    proposalValidity: text('proposalValidity'),
    correspondenceName: text('correspondenceName'),
    clarificationDeadline: text('clarificationDeadline'),
    financialProposalItems: text('financialProposalItems'),
    contractType: text('contractType'),
    deliverables: idsStartingWith(page, 'deliverableNameStd_').map((node) => textOf(node)),
    provisionalSums: idsStartingWith(page, 'provisionalSumMeaningStd_').map((node) => {
      const suffix = (page.$(node).attr('id') ?? '').slice('provisionalSumMeaningStd'.length);
      return { label: textOf(node), amount: idText(page, `provisionalSumAmountStd${suffix}`) };
    }),
    contingency: text('contingency'),
    maximumBudget: text('maximumBudget'),
    proposalDeadline: text('proposalDeadline'),
    minimumTechnicalScore: text('minimumTechnicalScore'),
    expectedNegotiationDate: text('expectedNegotiationDate'),
    expectedCommencementDate: text('expectedCommencementDate'),
  };
}

/**
 * The first executing agency contact. Its fields carry a per-record suffix
 * (`execAgencyContactPerson1_0__123556271`), so each is found by the suffix
 * of the contact person's own id.
 */
function agencyContact(page: HtmlDocument): CsrnDataSheet['executingAgencyContact'] {
  const person = idsStartingWith(page, 'execAgencyContactPerson')[0];
  if (person === undefined) {
    return null;
  }
  const suffix = (page.$(person).attr('id') ?? '').slice('execAgencyContactPerson'.length);
  const field = (name: string): string => idText(page, `execAgency${name}${suffix}`);
  return {
    name: textOf(person),
    designation: field('Designation'),
    organization: field('Name'),
    address: field('Address'),
    country: field('Country'),
    phone: field('Phone'),
    email: field('Email'),
  };
}
