import {
  type CanonicalRequirementKey,
  DERIVED_RECORD_FIELDS,
  type ExpressionNode,
  PROFILE_COLLECTIONS,
  PROFILE_SCALAR_FIELDS,
} from '@pintell/contracts';

import type { KeyCatalogue } from '../key-catalogue.js';

/**
 * What each canonical key means. Typed by the contracts vocabulary, so adding
 * a key there without describing it here is a compile error — the model is
 * offered the key as an enum and needs to know when to choose it.
 */
export const KEY_GLOSSARY: Readonly<Record<CanonicalRequirementKey, string>> = {
  annual_turnover_avg: 'average annual turnover over a stated period (money)',
  liquid_assets:
    'liquid assets, working capital or a cash-flow amount the bidder must hold (money)',
  financial_resources_access: 'access to credit lines or other financial resources (money)',
  audited_financial_statements_years: 'years of audited financial statements to submit (number)',
  bid_security: 'bid security or bid-securing declaration the bid must carry (money)',
  general_experience_years: 'years in business or of general professional experience (number)',
  similar_contracts_count: 'number of similar contracts completed (count of contracts)',
  specific_experience:
    'experience in a named sector, region or kind of work without a contract count',
  key_experts: 'a firm-level condition on the number or make-up of key staff',
  equipment: 'equipment the bidder must own or have access to',
  legal_registration: 'legal registration or incorporation of the bidder (boolean)',
  nationality_eligibility:
    "eligibility by the bidder's nationality or country (member countries only): nationality_eligibility == true, which the engine reads from the bidder's country and the bank's member list",
  not_debarred: 'not debarred, suspended or sanctioned (boolean)',
  no_conflict_of_interest: 'no conflict of interest (boolean)',
  pending_litigation:
    'litigation pending against the bidder, a boolean that is true when some is pending: "no pending litigation" is pending_litigation == false; a cap on it ("not exceeding 30% of net worth") keeps its number and unit',
  historical_non_performance: 'history of non-performing or terminated contracts',
  manufacturer_authorization: "manufacturer's authorisation to supply the goods",
  local_presence: 'a local office, branch or representative (boolean)',
  quality_certification: 'a quality management certificate such as ISO 9001',
  environmental_certification: 'an environmental or safety certificate such as ISO 14001',
  professional_license: 'a professional licence or registration with a named body',
  academic_degree: 'an academic degree required of an individual consultant',
  language_proficiency: 'a language skill required of the bidder or consultant',
};

export interface WorkedExample {
  sentence: string;
  expression: ExpressionNode;
}

const usd = (amount: number) => ({ amount, currency: 'USD' });

/**
 * Worked examples, kept as data so a test can parse every one of them with the
 * contracts grammar and check its entity and field names against the vendor
 * profile vocabulary — the legacy prompt taught `contract`/`year` while the
 * engine counted `contracts`/`completed_year`.
 */
export const WORKED_EXAMPLES: readonly WorkedExample[] = [
  {
    sentence:
      'Minimum average annual turnover of USD 28,000,000.00 calculated as total certified payments received within past three years (2023-2025).',
    expression: { kind: 'scalar', key: 'annual_turnover_avg', op: '>=', value: usd(28_000_000) },
  },
  {
    sentence:
      'Participation in at least two (2) contracts each with a value of at least USD 22,400,000.00 or one (1) contract with a value of at least USD 42,000,000.00 within the last ten (10) years (2016-2025).',
    expression: {
      kind: 'any',
      children: [
        {
          kind: 'count',
          entity: 'contracts',
          op: '>=',
          value: 2,
          where: [
            { field: 'consulting_value', op: '>=', value: usd(22_400_000) },
            { field: 'completed_year', op: '>=', value: 2016 },
          ],
        },
        {
          kind: 'count',
          entity: 'contracts',
          op: '>=',
          value: 1,
          where: [
            { field: 'consulting_value', op: '>=', value: usd(42_000_000) },
            { field: 'completed_year', op: '>=', value: 2016 },
          ],
        },
      ],
    },
  },
  {
    sentence:
      'At least 1 project in the field of roads or bridges as a leading consulting company, with a consulting budget of at least USD 5 million, since 1 January 2016.',
    // Two named kinds of work, not the sector: transport would also pass a
    // railway project the tender never asked for. One count over both, so
    // "at least 2" is met by one project of each.
    expression: {
      kind: 'count',
      entity: 'contracts',
      op: '>=',
      value: 1,
      where: [
        { field: 'subsectors', op: '==', value: ['roads_highways', 'bridges'] },
        { field: 'lead', op: '==', value: true },
        { field: 'consulting_value', op: '>=', value: usd(5_000_000) },
        { field: 'completed_year', op: '>=', value: 2016 },
      ],
    },
  },
  {
    sentence:
      'At least 1 experience in an IFI-financed project with a total project cost of at least USD 100 million.',
    expression: {
      kind: 'exists',
      entity: 'contracts',
      where: [
        { field: 'funded_by_ifi', op: '==', value: true },
        { field: 'project_value', op: '>=', value: usd(100_000_000) },
      ],
    },
  },
  {
    sentence: 'The Consultant must have at least 3 years of experience in museum projects.',
    expression: {
      kind: 'scalar',
      key: 'general_experience_years',
      op: '>=',
      value: 3,
      unit: 'years',
    },
  },
  {
    sentence: 'The Bidder shall hold a valid ISO 9001 certificate.',
    expression: {
      kind: 'exists',
      entity: 'certificates',
      where: [{ field: 'name', op: '==', value: 'ISO 9001' }],
    },
  },
  {
    sentence: 'Firms debarred by the World Bank are not eligible.',
    expression: { kind: 'scalar', key: 'not_debarred', op: '==', value: true },
  },
  {
    sentence:
      'Experience in at least one donor-funded project in Central Asia on public financial management.',
    expression: {
      kind: 'exists',
      entity: 'assignments',
      where: [
        { field: 'funded_by_ifi', op: '==', value: true },
        { field: 'country', op: '==', value: 'Central Asia' },
      ],
    },
  },
  {
    sentence: "A Master's degree in economics, finance or a related field.",
    expression: { kind: 'scalar', key: 'academic_degree_level', op: '>=', value: 2 },
  },
];

/**
 * What a tree can and cannot check. The trees a model writes by default
 * compare the notice's phrases with the bidder's own wording, which never
 * matches word for word — the engine now reads such a mismatch as open, but
 * a tree that only ever asks is worth less than one that can answer.
 */
const CHECKABLE_RULES = `WHAT A TREE CAN CHECK
A tree is only worth what it compares. Write one the profile can answer; when none can, the criterion still goes in, as a yes or no the bidder declares (the last rule). Never leave a criterion out because it is hard to check, and keep every stated preference as one with isMandatory false:
- Never filter prose with == or !=. description, title, client and partners — and an expert's role, degree and field — hold the bidder's own wording, where no phrase of the document will be found. Filter on the structured fields instead (country, consulting_value, project_value, completed_year, start_year, lead, firm_role, status, funded_by_ifi, funder_type, client_type, successfully_completed, framework (a boolean: a framework or multi-year contract), and the coded sector, subsectors and services below) and leave the rest of the subject matter to the label and the quote. The one exception: a kind of work no code fits is a description filter carrying the document's own words for it (see the codes below).
- A degree is the scalar academic_degree_level: 1 for a bachelor's, 2 for a master's, 3 for a doctorate, compared with >=.
- A country filter takes a country, or a region exactly as the document names it ("Central Asia", "CIS", "South Caucasus"): the engine knows which countries a region covers. Never put a region in any other field.
- A language is an exists over languages with language == the language; add proficiency only when the document grades it.
- Knowledge, familiarity or a skill the profile cannot hold — of a procedure, a policy, a donor's guidelines; analytical, writing or communication skills; the ability to work independently — is a yes or no the bidder declares: {"kind":"scalar","key":<the criterion's key>,"op":"==","value":true}.`;

/** What the editor offers today, plus derived fields: a legacy name is read, never taught. */
function renderVocabulary(): string {
  const scalars = PROFILE_SCALAR_FIELDS.filter((field) => field.legacy !== true)
    .map((field) => `${field.key} (${field.kind})`)
    .join(', ');
  const collections = PROFILE_COLLECTIONS.filter((collection) => collection.legacy !== true)
    .map((collection) => {
      const fields = [
        ...collection.fields.filter((field) => field.legacy !== true),
        ...(DERIVED_RECORD_FIELDS[collection.entity] ?? []),
      ];
      return `  ${collection.entity}: ${fields.map((field) => `${field.key} (${field.kind})`).join(', ')}`;
    })
    .join('\n');
  return `Declared values a scalar can name:\n  ${scalars}\nRecord collections a count or exists can run over (entity: fields):\n${collections}`;
}

function renderGlossary(catalogue: KeyCatalogue): string {
  if (catalogue.length === 0) {
    return '  (none in this deployment: write every criterion as other:<name>)';
  }
  return catalogue.map((entry) => `  ${entry.key} - ${entry.meaning}`).join('\n');
}

function renderExamples(): string {
  return WORKED_EXAMPLES.map(
    (example) => `  "${example.sentence}"\n  -> ${JSON.stringify(example.expression)}`,
  ).join('\n\n');
}

/**
 * The expression grammar, the key vocabulary and the value rules. The
 * vocabulary is the active key catalogue, so a key operators add or
 * deactivate changes what the model is taught as well as what it is offered.
 */
export function grammarSection(catalogue: KeyCatalogue): string {
  return `THE KEY
\`key\` names the criterion. Use one of the keys the schema offers; each means:
${renderGlossary(catalogue)}
When none fits, write \`other:\` followed by a short snake_case name, such as \`other:site_visit_certificate\`. Never invent a new spelling of a canonical key; one criterion under two names becomes two rows a vendor has to answer twice.

THE EXPRESSION GRAMMAR
\`expression\` is a tree in the engine's own vocabulary. Field names are not negotiable: a tree with the right meaning under the wrong names is discarded unparsed.

  scalar - one declared value of the bidder compared to a threshold: {"kind":"scalar","key":..,"op":..,"value":..}. Money goes in "value" as {"amount":..,"currency":..}; "unit" is only for non-money units such as "years" or "%".
  count  - how many records of one kind satisfy some filters: {"kind":"count","entity":..,"op":..,"value":<whole number>,"where":[{"field":..,"op":..,"value":..}]}.
  exists - at least one record satisfying the filters: {"kind":"exists","entity":..,"where":[..]}. No "op" or "value" of its own.
  any    - at least one child holds: {"kind":"any","children":[..]}. Use it when the document offers alternatives ("two contracts of X or one of Y").
  all    - every child holds. Rarely needed: where a document states two conditions, return two requirements, because two simple trees a reader can check beat one nested tree they cannot. Use \`all\` only for conditions that make no sense apart.
  not    - the child must not hold: {"kind":"not","child":..}. Only when no positive form exists.
Operators are >=, >, <=, <, ==, !=. Nest at most one level: the children of any/all and the child of not are scalar, count or exists nodes.

Name what the vendor profile holds, so the tree can be evaluated:
${renderVocabulary()}
A scalar's key is the declared value it compares; when the profile has none for this criterion, use the requirement's own key.

${CHECKABLE_RULES}

Worked examples:
${renderExamples()}

VALUES
Amounts are plain numbers with no separators or currency symbols, with "million" and "billion" multiplied out. The currency is its ISO 4217 code: US$ and $ are USD, € is EUR, soum or сум is UZS. If the document gives an amount with no currency you can identify, write the plain number, put the currency word as written in "unit", and lower \`confidence\`. Years are four-digit numbers. Where a number is spelled and repeated in digits — "two (2)", "ten (10)" — use the digits. A boolean condition compares to true or false, never to 1 or 0.

\`appliesTo\` says who must meet it: "single" unless the document says how a joint venture is treated — "jv_combined" when the partners' figures are added together, "jv_each" when every partner must meet it, "jv_at_least_one" when one partner must. \`isMandatory\` is false only for a stated preference or desirable attribute.`;
}
