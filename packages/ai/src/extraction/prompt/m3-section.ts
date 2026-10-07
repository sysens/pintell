import {
  CLIENT_TYPES,
  FIRM_ROLES,
  FUNDER_TYPES,
  PROFILE_SECTOR_CODES,
  PROFILE_SECTORS,
  REGISTRATION_SYSTEMS,
  SERVICES,
} from '@pintell/contracts';

/**
 * What M3 (pre-RFP eligibility and shortlist fit) asks of a reading beyond the
 * tree: where the criterion sits in the selection, what its wording leaves
 * open, which of a project's two values it means, the coded vocabulary of
 * roles, sectors and services, and the selection's own rules. Kept apart from
 * the grammar so each part of the prompt stays one subject.
 */
export const TIER_SECTION = `WHAT THE CRITERION DECIDES
\`tier\` places the criterion in the selection, read off the document:
  gate      - a condition of taking part at all: the eligibility of the firm's country, a registration the bank requires (ADB CMS, EBRD ECEPP), not being debarred or sanctioned, no conflict of interest. A firm that misses it is out, whatever else it has.
  minimum   - a pass/fail shortlisting threshold the firm must reach: at least N similar assignments, a turnover, years in business, a contract value.
  graded    - earns points or rank among firms that are in: "preference will be given", "an advantage", a criterion with points or a weight.
  strategic - a rule of how to bid rather than who may: the lead firm must hold the largest share of the JV, a sub-consultant may not also bid as a lead. The rules listed under THE SELECTION'S OWN RULES (one EOI per firm, whether a JV is allowed, the languages) go in \`tenderRules\` and never here.
A threshold with points attached is graded only where the document says a firm below it stays in the running; otherwise it is a minimum.

WHAT THE WORDING LEAVES OPEN
\`ambiguityFlags\` names what the criterion's own wording leaves unclear, so the bidder asks the client instead of guessing. Leave it empty when the sentence is plain. Flag what this document leaves open, never your own doubt about the reading (that is \`confidence\`):
  value_basis_unclear     - an amount without saying whether it is the consultant's own contract or the whole project's cost
  jv_application_unclear  - joint ventures are allowed but the document does not say whether this threshold applies to each member or to the members together
  period_unclear          - a period without saying whether the work must be completed in it or merely carried out
  role_unclear            - the role the firm must have held is not clear
  scope_unclear           - "similar" work without saying similar in what
  threshold_unclear       - the number itself is cut, garbled or contradicted
  currency_unclear        - an amount in no identifiable currency
  versions_conflict       - the document's language versions state the criterion differently
A flagged criterion is never decided either way: the bidder is told to ask. value_basis_unclear is the exception: the engine checks both values and asks only where they disagree. Do not flag a criterion the document states plainly.

TWO VALUES OF ONE PROJECT
A contract record holds two amounts that are never interchangeable: consulting_value, what the firm's own contract was worth (its fee, its consulting budget, its share of the contract), and project_value, the cost of the whole project or investment the contract served. "A consulting budget of at least USD 5 million" is consulting_value; "a project with a total cost of at least USD 100 million" is project_value; "contracts each with a value of at least X" is the bidder's own contract, consulting_value. Only when you cannot tell which of the two an amount means, filter on value and add value_basis_unclear: the engine then checks both and asks where they disagree.`;

function renderSubsectors(): string {
  return PROFILE_SECTOR_CODES.map(
    (sector) => `    ${sector}: ${PROFILE_SECTORS[sector].join(', ')}`,
  ).join('\n');
}

/** The coded fields of a contract record, with every code the profile can hold. */
export const CODES_SECTION = `ROLES, SECTORS AND SERVICES ARE CODES
These record fields hold codes, never the bidder's wording, so filter them with == on a code from these lists and nothing else:
  firm_role: ${FIRM_ROLES.join(', ')}. "As a lead firm", "as the leading consultant", "as lead or sole consultant" is lead == true, which holds for a sole consultant and a JV lead alike; "as a lead or a JV member" needs no role filter.
  sector: ${PROFILE_SECTOR_CODES.join(', ')}
  subsectors (by sector):
${renderSubsectors()}
  services: ${SERVICES.join(', ')}
  funder_type: ${FUNDER_TYPES.join(', ')}
  client_type: ${CLIENT_TYPES.join(', ')}
  registrations.system: ${REGISTRATION_SYSTEMS.join(', ')}. "Registered in ADB's Consultant Management System" is exists registrations where system == ADB_CMS and status == active — never a key of its own
A kind of work is a subsectors filter, which holds when the record lists that subsector. Where the document offers several kinds of work as alternatives ("roads or bridges"), list them in one filter — {"field":"subsectors","op":"==","value":["roads_highways","bridges"]} holds when the record lists any of them — never the sector they share: transport also holds railways and every other subsector the document did not name. One count over the list, never one count per code: "at least 2 projects in roads or bridges" is met by one project of each. A list holds codes of one field only, at most eight. Use a sector filter only when the document names the whole field ("in the water and sanitation sector", "in transport"). A kind of service ("project management", "construction supervision") is a services filter. "Financed by an IFI", "a multilateral development bank" or "donor-funded" is funded_by_ifi == true. Where no code fits the kind of work the document names, filter description == "<the document's own words for that work>" instead: the engine never fails a project on prose, and the similarity check reads each project against those words. Never leave the kind of work unfiltered: a count with no subject passes on any project.`;

/** The selection's own rules (M3 §3 "jv_rules", "submission"), read once per source. */
export const TENDER_RULES_SECTION = `THE SELECTION'S OWN RULES
\`tenderRules\` records how the selection is run, once for the whole text, from the sentences that state it — copied into \`evidenceQuotes\` under the quote rule:
  selectionMethod                - QCBS, QBS, FBS, LCS, CQS or the like, as the document names it
  submissionLanguages            - ISO 639-1 codes of the languages the EOI may be written in: ["en"] for "in English". Only from a sentence about the EOI or the proposal itself: the language of reports and other deliverables ("the Inception Report shall also be provided in Azerbaijani") is not it
  jvAllowed                      - yes where firms may associate as a joint venture (or with sub-consultants to enhance their qualifications), no where the document forbids it
  jvEvaluation                   - combined when the members' experience is added together, each_member when every member is evaluated separately, lead_only when only the lead's counts
  subconsultantExperienceCounted - no where a sub-consultant's experience "will not be taken into account"
  oneEoiPerFirm                  - yes where a firm may take part in only one EOI, alone or in a JV
  keyExpertsEvaluatedAtShortlist - no where key experts "will not be evaluated at the shortlisting stage"
  ambiguityFlags                 - what the rules leave open; jv_application_unclear where members are "evaluated separately" without saying whether each must meet every threshold
A rule the text does not state is not_stated, never no (selectionMethod is null); set \`tenderRules\` to null when the text states none of them. These rules are not requirements: do not repeat them under \`requirements\`.`;
