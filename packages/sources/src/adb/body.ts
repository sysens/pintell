import type { CsrnRecord } from './csrn-reader.js';
import type { CsrnRow } from './listing-parser.js';

/**
 * The notice body, composed from the facts the CSRN's tabs state.
 *
 * ADB publishes no notice text: its tabs state their facts in labelled cells.
 * So the body is labelled lines, ordered so the facts a bidder screens on come
 * first — full-text search, the semantic index and the model reading the
 * notice all do better with that than with the page's layout order. It is
 * derived rather than verbatim, which is why the profile's own rendered text
 * is appended last: it is what makes each line checkable against its source.
 */
export function composeCsrnBody(row: CsrnRow, record: CsrnRecord): string {
  const { profile, tor, cost, dataSheet, evaluation } = record;
  const lines: string[] = [row.title];
  const joined = (separator: string, ...parts: readonly string[]): string =>
    parts.filter((part) => part.trim() !== '').join(separator);
  const add = (label: string, value: string | readonly string[]): void => {
    const text =
      typeof value === 'string' ? value.trim() : value.filter((item) => item !== '').join(' / ');
    if (text !== '') {
      lines.push(`${label}: ${text}`);
    }
  };

  add('Country of assignment', profile.countryOfAssignment);
  add('Consultant type', profile.consultantType);
  add('Selection method', profile.selectionMethod);
  add('Consultant source', profile.consultantSource);
  add('Technical proposal', profile.proposalType);
  add('Package number', profile.packageNo);
  add('Package name', profile.packageName);
  add('Expertise', row.expertise);
  add('Engagement period', joined(' ', profile.engagementDuration, profile.engagementUnit));
  add('Engagement period (months)', profile.engagementDuration === '' ? row.engagementMonths : '');
  add('Total inputs', profile.totalInputs);
  // Recorded as published — currency and amount, unparsed — next to the parsed
  // estimated value, so the figure a bidder decides on is readable in the body too.
  add('Consulting services budget', joined(' ', profile.budgetCurrency, profile.budgetAmount));
  add('Budget type', profile.budgetType);
  add('Contract type', profile.contractType);
  add('Approval number', profile.approvalNo);
  add('Approval date', profile.approvalDate);
  add('Estimated commencement date', profile.commencementDate);
  add('Country of eligibility for national consultants', profile.countryOfEligibility);
  add(
    'Open to non-member countries',
    profile.openToNonMemberCountries === null
      ? ''
      : profile.openToNonMemberCountries
        ? 'Yes'
        : 'No',
  );
  add('Advertisement status', profile.statusNote);

  for (const agency of profile.agencies) {
    const where = agency.country === '' ? '' : ` (${agency.country})`;
    add(agency.role === '' ? 'Agency' : agency.role, `${agency.name}${where}`);
  }
  if (profile.officerName !== '') {
    add('Project officer', joined(', ', profile.officerName, profile.officerDesignation));
    add('Project officer organization', profile.officerOrganization);
    add('Project officer e-mail', profile.officerEmail);
  }
  add(
    'Contact person for inquiries',
    joined(', ', profile.inquiriesName, profile.inquiriesDesignation),
  );
  add('Contact person e-mail', profile.inquiriesEmail);

  if (tor !== null) {
    add('Primary expertise', [tor.expertise, tor.expertiseGroup]);
    add('ToR keywords', tor.keywords);
    for (const position of tor.positions) {
      add(`Position (${position.origin})`, joined(', ', position.title, position.personMonths));
    }
    add('Minimum qualification requirements', tor.minimumQualifications);
    add('Objective and purpose of the assignment', tor.objective);
    add('Scope of work', tor.scope);
    add('Detailed tasks and expected output', tor.tasks);
  }
  for (const item of cost?.items ?? []) {
    add(`Cost estimate — ${item.label}`, joined(' ', cost?.currency ?? '', item.amount));
  }
  if (dataSheet !== null) {
    add('Correspondence concerning the RFP is sent to', dataSheet.correspondenceName);
    add('Clarifications may be requested not later than', dataSheet.clarificationDeadline);
    add('Validity of proposal', dataSheet.proposalValidity);
    add('Eligible countries for nominated personnel', dataSheet.eligibleCountriesForPersonnel);
    add('Minimum qualifying technical score', dataSheet.minimumTechnicalScore);
    add('Expected deliverables', dataSheet.deliverables);
  }
  for (const row of evaluation?.rows ?? []) {
    add(`Evaluation — ${row.label}`, row.points);
  }
  for (const attachment of record.attachments) {
    add(`Attachment — ${attachment.title}`, attachment.description || attachment.title);
  }
  if (profile.history.length > 0) {
    add(
      'Advertisement history',
      profile.history
        .map((entry) =>
          [
            entry.type,
            entry.published === '' ? '' : `published ${entry.published}`,
            entry.deadline === '' ? '' : `deadline ${entry.deadline}`,
          ]
            .filter((part) => part !== '')
            .join(' '),
        )
        .join('; '),
    );
  }
  add('Possibility of contract extension', profile.contractExtensionNote);

  if (profile.profileText.trim() !== '') {
    lines.push('', '--- Profile page as published ---', profile.profileText.trim());
  }
  return lines.join('\n');
}
