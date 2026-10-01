import type { ManualNoticeRecord } from '@pintell/contracts';

import { nextRowKey } from '@/features/expert-form/draft';

import type { NoticeDraft, TriState } from './draft';

const text = (value: string | null): string => value ?? '';
const numberText = (value: number | null): string => (value === null ? '' : String(value));
const lines = (values: readonly string[]): string => values.join('\n');
const tri = (value: boolean | null): TriState => (value === null ? null : value ? 'yes' : 'no');

/**
 * A saved manual notice as the edit form's draft. The saved country list holds the primary
 * country too (the API adds it); the form lists only the further ones.
 */
export function draftFromRecord(record: ManualNoticeRecord): NoticeDraft {
  const fields = record.fields;
  const opportunity = fields.opportunity;
  const submission = opportunity?.submission ?? null;
  const person = submission?.contact ?? null;
  const cost = opportunity?.costEstimate ?? null;
  const evaluation = opportunity?.evaluation ?? null;
  const terms = opportunity?.terms ?? null;
  const eligibility = opportunity?.eligibility ?? null;
  const apply = opportunity?.applyChannel ?? { kind: 'none' as const };
  const primary = fields.country.trim().toLowerCase();

  return {
    title: fields.title,
    country: fields.country,
    countries: lines(fields.countries.filter((country) => country.toLowerCase() !== primary)),
    source: fields.source,
    funderName: text(fields.funderName),
    bankNoticeNumber: text(record.bankNoticeNumber),
    noticeType: text(fields.noticeType),
    noticeStatus: text(fields.noticeStatus),
    noticeLanguage: text(fields.noticeLanguage),
    opportunityKind: fields.opportunityKind,
    category: fields.category,
    subcategory: fields.subcategory,
    consultingAudience: fields.consultingAudience,
    procurementGroup: text(fields.procurementGroup),
    procurementMethodCode: text(fields.procurementMethodCode),
    procurementMethodName: text(fields.procurementMethodName),
    sectors: [...fields.sectors],
    sectorLabels: lines(fields.sectorLabels),
    noticeDate: text(fields.noticeDate),
    submissionDate: text(fields.submissionDate),
    deadlineDate: text(fields.deadlineDate),
    deadlineTime: text(fields.deadlineTime),
    deadlineTimeZone: text(fields.deadlineTimeZone),
    estimatedValue: numberText(fields.estimatedValue),
    currency: text(fields.currency),
    budgetType: fields.budgetType,
    costCurrency: cost?.currency ?? '',
    costItems: (cost?.items ?? []).map((item) => ({
      key: nextRowKey(),
      label: item.label,
      description: text(item.description),
      amount: String(item.amount),
      competitive: tri(item.competitive),
    })),
    competitiveSubtotal: numberText(cost?.competitiveSubtotal ?? null),
    nonCompetitiveSubtotal: numberText(cost?.nonCompetitiveSubtotal ?? null),
    costTotal: numberText(cost?.total ?? null),
    costBudgetType: cost?.budgetType ?? null,
    projectId: text(fields.projectId),
    projectName: text(fields.projectName),
    bidReference: text(fields.bidReference),
    contactName: text(fields.contactName),
    contactOrganization: text(fields.contactOrganization),
    contactAddress: text(fields.contactAddress),
    contactCity: text(fields.contactCity),
    contactCountry: text(fields.contactCountry),
    contactPhone: text(fields.contactPhone),
    contactEmail: text(fields.contactEmail),
    contactWebUrl: text(fields.contactWebUrl),
    bodyHtml: fields.bodyHtml,
    termsObjective: text(terms?.objective ?? null),
    termsScope: text(terms?.scope ?? null),
    termsOutputs: text(terms?.outputs ?? null),
    termsExpertise: lines(terms?.expertise ?? []),
    termsKeywords: lines(terms?.keywords ?? []),
    submissionFormat: text(submission?.format ?? null),
    submissionLanguage: text(submission?.language ?? null),
    clarificationDeadline: text(submission?.clarificationDeadline ?? null),
    proposalValidity: text(submission?.proposalValidity ?? null),
    personName: text(person?.name ?? null),
    personRole: text(person?.role ?? null),
    personOrganization: text(person?.organization ?? null),
    personAddress: text(person?.address ?? null),
    personPhones: lines(person?.phones ?? []),
    personEmails: lines(person?.emails ?? []),
    personCcEmails: lines(person?.ccEmails ?? []),
    applyKind: apply.kind,
    applyUrl: apply.kind === 'portal' ? apply.url : '',
    applyDeepLink: apply.kind === 'portal' ? apply.deepLink : false,
    applyReference: apply.kind === 'portal' ? text(apply.reference) : '',
    applyEmail: apply.kind === 'email' ? apply.email : '',
    criteria: (evaluation?.criteria ?? []).map((criterion) => ({
      key: nextRowKey(),
      label: criterion.label,
      part: criterion.part,
      group: text(criterion.group),
      maxPoints: numberText(criterion.maxPoints),
      weightPercent: numberText(criterion.weightPercent),
      passThreshold: numberText(criterion.passThreshold),
      evidenceRequired: text(criterion.evidenceRequired),
    })),
    totalPoints: numberText(evaluation?.totalPoints ?? null),
    passThreshold: numberText(evaluation?.passThreshold ?? null),
    personnelWeights: (evaluation?.personnelWeights ?? []).map((weight) => ({
      key: nextRowKey(),
      origin: weight.origin,
      aspect: weight.aspect,
      label: weight.label,
      weightPercent: String(weight.weightPercent),
    })),
    positions: (opportunity?.positions ?? []).map((position) => ({
      key: nextRowKey(),
      title: position.title,
      count: String(position.count),
      personMonths: numberText(position.personMonths),
      inputs: text(position.inputs),
      origin: position.origin,
      isTeamLeader: position.isTeamLeader,
      placeOfAssignment: text(position.placeOfAssignment),
      minimumQualifications: text(position.minimumQualifications),
    })),
    engagementMonths: numberText(opportunity?.engagementMonths ?? null),
    contractType: text(opportunity?.contractType ?? null),
    openToNonMembers: tri(eligibility?.openToNonMemberCountries ?? null),
    personnelCountries: text(eligibility?.personnelCountries ?? null),
    nationalCountries: lines(eligibility?.nationalCountries ?? []),
    // Saved documents are listed apart; these rows are links to add.
    documentLinks: [],
  };
}
