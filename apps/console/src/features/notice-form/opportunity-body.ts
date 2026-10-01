import type {
  CostItemDraft,
  CriterionDraft,
  NoticeDraft,
  PersonnelWeightDraft,
  PositionDraft,
} from './draft';
import type { OpportunityCandidate } from './candidate';
import { dateOrNull, readLines, textOrNull, yesNo, type NumberReader } from './read-text';

const empty = (...texts: string[]) => texts.every((value) => value.trim() === '');

// A row nobody typed into (an untouched "Add") is dropped, not reported as a mistake.
export const blankRow = {
  costItem: (row: CostItemDraft) =>
    empty(row.label, row.description, row.amount) && row.competitive === null,
  criterion: (row: CriterionDraft) =>
    row.part === 'other' &&
    empty(
      row.label,
      row.group,
      row.maxPoints,
      row.weightPercent,
      row.passThreshold,
      row.evidenceRequired,
    ),
  weight: (row: PersonnelWeightDraft) => empty(row.label, row.weightPercent),
  position: (row: PositionDraft) =>
    (row.count.trim() === '' || row.count.trim() === '1') &&
    row.origin === null &&
    !row.isTeamLeader &&
    empty(
      row.title,
      row.personMonths,
      row.inputs,
      row.placeOfAssignment,
      row.minimumQualifications,
    ),
};

export interface PreparedOpportunity {
  /** Null when no opportunity fact was filled in. */
  candidate: OpportunityCandidate | null;
  rowKeys: {
    costItems: string[];
    criteria: string[];
    personnelWeights: string[];
    positions: string[];
  };
}

type Contact = NonNullable<OpportunityCandidate['submission']['contact']>;
type ApplyChannel = OpportunityCandidate['applyChannel'];

function contactOf(draft: NoticeDraft): Contact | null {
  const contact: Contact = {
    name: textOrNull(draft.personName),
    role: textOrNull(draft.personRole),
    organization: textOrNull(draft.personOrganization),
    address: textOrNull(draft.personAddress),
    phones: readLines(draft.personPhones),
    emails: readLines(draft.personEmails),
    ccEmails: readLines(draft.personCcEmails),
  };
  const filled =
    [contact.name, contact.role, contact.organization, contact.address].some((v) => v !== null) ||
    contact.phones.length + contact.emails.length + contact.ccEmails.length > 0;
  return filled ? contact : null;
}

function applyChannelOf(draft: NoticeDraft): ApplyChannel {
  switch (draft.applyKind) {
    case 'none':
      return { kind: 'none' };
    case 'portal':
      return {
        kind: 'portal',
        url: textOrNull(draft.applyUrl),
        deepLink: draft.applyDeepLink,
        reference: textOrNull(draft.applyReference),
      };
    case 'email':
      return { kind: 'email', email: textOrNull(draft.applyEmail) };
  }
}

/**
 * The opportunity facts of the draft in the contract's nesting. A group nobody filled in is
 * null (cost estimate, evaluation, ToR summary), and so is the whole opportunity.
 */
export function prepareOpportunity(draft: NoticeDraft, numbers: NumberReader): PreparedOpportunity {
  const items = draft.costItems.filter((row) => !blankRow.costItem(row));
  const criteria = draft.criteria.filter((row) => !blankRow.criterion(row));
  const weights = draft.personnelWeights.filter((row) => !blankRow.weight(row));
  const positions = draft.positions.filter((row) => !blankRow.position(row));
  const at = (path: string) => `opportunity.${path}`;

  const cost = {
    currency: textOrNull(draft.costCurrency),
    items: items.map((row) => ({
      label: textOrNull(row.label),
      description: textOrNull(row.description),
      amount: numbers.read(row.amount, `${row.key}.amount`),
      competitive: yesNo(row.competitive),
    })),
    competitiveSubtotal: numbers.read(
      draft.competitiveSubtotal,
      at('costEstimate.competitiveSubtotal'),
    ),
    nonCompetitiveSubtotal: numbers.read(
      draft.nonCompetitiveSubtotal,
      at('costEstimate.nonCompetitiveSubtotal'),
    ),
    total: numbers.read(draft.costTotal, at('costEstimate.total')),
    budgetType: draft.costBudgetType,
  };
  const evaluation = {
    criteria: criteria.map((row) => ({
      label: textOrNull(row.label),
      part: row.part,
      group: textOrNull(row.group),
      maxPoints: numbers.read(row.maxPoints, `${row.key}.maxPoints`),
      weightPercent: numbers.read(row.weightPercent, `${row.key}.weightPercent`),
      passThreshold: numbers.read(row.passThreshold, `${row.key}.passThreshold`),
      evidenceRequired: textOrNull(row.evidenceRequired),
    })),
    totalPoints: numbers.read(draft.totalPoints, at('evaluation.totalPoints')),
    passThreshold: numbers.read(draft.passThreshold, at('evaluation.passThreshold')),
    personnelWeights: weights.map((row) => ({
      origin: row.origin,
      aspect: row.aspect,
      label: textOrNull(row.label),
      weightPercent: numbers.read(row.weightPercent, `${row.key}.weightPercent`),
    })),
  };
  const terms = {
    expertise: readLines(draft.termsExpertise),
    keywords: readLines(draft.termsKeywords),
    objective: textOrNull(draft.termsObjective),
    scope: textOrNull(draft.termsScope),
    outputs: textOrNull(draft.termsOutputs),
  };
  const candidate: OpportunityCandidate = {
    submission: {
      contact: contactOf(draft),
      format: textOrNull(draft.submissionFormat),
      language: textOrNull(draft.submissionLanguage),
      clarificationDeadline: dateOrNull(draft.clarificationDeadline),
      proposalValidity: dateOrNull(draft.proposalValidity),
    },
    costEstimate:
      cost.currency === null &&
      cost.items.length === 0 &&
      cost.competitiveSubtotal === null &&
      cost.nonCompetitiveSubtotal === null &&
      cost.total === null &&
      cost.budgetType === null
        ? null
        : cost,
    evaluation:
      evaluation.criteria.length === 0 &&
      evaluation.personnelWeights.length === 0 &&
      evaluation.totalPoints === null &&
      evaluation.passThreshold === null
        ? null
        : evaluation,
    positions: positions.map((row) => ({
      title: textOrNull(row.title),
      count: numbers.read(row.count, `${row.key}.count`),
      personMonths: numbers.read(row.personMonths, `${row.key}.personMonths`),
      inputs: textOrNull(row.inputs),
      origin: row.origin,
      isTeamLeader: row.isTeamLeader,
      placeOfAssignment: textOrNull(row.placeOfAssignment),
      minimumQualifications: textOrNull(row.minimumQualifications),
    })),
    applyChannel: applyChannelOf(draft),
    engagementMonths: numbers.read(draft.engagementMonths, at('engagementMonths')),
    contractType: textOrNull(draft.contractType),
    eligibility: {
      openToNonMemberCountries: yesNo(draft.openToNonMembers),
      personnelCountries: textOrNull(draft.personnelCountries),
      nationalCountries: readLines(draft.nationalCountries),
    },
    terms:
      terms.expertise.length + terms.keywords.length === 0 &&
      terms.objective === null &&
      terms.scope === null &&
      terms.outputs === null
        ? null
        : terms,
  };
  return {
    candidate: isUntouched(candidate) ? null : candidate,
    rowKeys: {
      costItems: items.map((row) => row.key),
      criteria: criteria.map((row) => row.key),
      personnelWeights: weights.map((row) => row.key),
      positions: positions.map((row) => row.key),
    },
  };
}

function isUntouched(candidate: OpportunityCandidate): boolean {
  const { submission, eligibility } = candidate;
  return (
    submission.contact === null &&
    submission.format === null &&
    submission.language === null &&
    submission.clarificationDeadline === null &&
    submission.proposalValidity === null &&
    candidate.costEstimate === null &&
    candidate.evaluation === null &&
    candidate.positions.length === 0 &&
    candidate.applyChannel.kind === 'none' &&
    candidate.engagementMonths === null &&
    candidate.contractType === null &&
    eligibility.openToNonMemberCountries === null &&
    eligibility.personnelCountries === null &&
    eligibility.nationalCountries.length === 0 &&
    candidate.terms === null
  );
}
