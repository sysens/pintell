import {
  CLIENT_TYPES,
  FIRM_ROLES,
  FUNDER_TYPES,
  PROFILE_SECTOR_CODES,
  PROFILE_SECTORS,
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
  strategic - a rule of how to bid rather than who may: one EOI per firm, a firm may not join two JVs.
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
A flagged criterion is never decided either way: the bidder is told to ask. Do not flag a criterion the document states plainly.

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
A broad field of work is a sector filter; a narrower one is a subsectors filter, which holds when the record lists that subsector. Where the document names several kinds of work as alternatives ("water supply or sewerage"), filter on the sector they share rather than writing two codes. A kind of service ("project management", "construction supervision") is a services filter. "Financed by an IFI", "a multilateral development bank" or "donor-funded" is funded_by_ifi == true. Where no code fits the document's words, leave the subject matter to the label and the quote and add scope_unclear.`;

/** The selection's own rules (M3 §3 "jv_rules", "submission"), read once per source. */
export const TENDER_RULES_SECTION = `THE SELECTION'S OWN RULES
\`tenderRules\` records how the selection is run, once for the whole text, from the sentences that state it — copied into \`evidenceQuotes\` under the quote rule:
  selectionMethod                - QCBS, QBS, FBS, LCS, CQS or the like, as the document names it
  submissionLanguages            - ISO 639-1 codes of the languages the EOI may be written in: ["en"] for "in English"
  jvAllowed                      - whether firms may associate as a joint venture (or with sub-consultants to enhance their qualifications)
  jvEvaluation                   - combined when the members' experience is added together, each_member when every member is evaluated separately, lead_only when only the lead's counts
  subconsultantExperienceCounted - false where a sub-consultant's experience "will not be taken into account"
  oneEoiPerFirm                  - true where a firm may take part in only one EOI, alone or in a JV
  keyExpertsEvaluatedAtShortlist - false where key experts "will not be evaluated at the shortlisting stage"
  ambiguityFlags                 - what the rules leave open; jv_application_unclear where members are "evaluated separately" without saying whether each must meet every threshold
A field the text does not state is null, never false; set \`tenderRules\` to null when the text states none of them. These rules are not requirements: do not repeat them under \`requirements\`.`;
