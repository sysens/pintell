import { DEFAULT_KEY_CATALOGUE, type KeyCatalogue } from '../key-catalogue.js';
import { grammarSection } from './grammar.js';
import { LABELS_SECTION } from './labels.js';
import { CODES_SECTION, TENDER_RULES_SECTION, TIER_SECTION } from './m3-section.js';
import { EXPERTS_SECTION, MODULE_ONE_SECTION } from './module-one.js';
import { CLOSING_SECTION, READING_SECTION } from './reading.js';

/**
 * Bump when the system prompt, the instructions or the output schema change in
 * a way that could move results; it is stored on every extraction run so a
 * quality shift is attributable rather than argued about.
 *
 * v5 (this rewrite) over the legacy v4: canonical requirement keys offered as an
 * enum with an `other:` escape (R9); money as amount plus ISO currency; the
 * all/any/not combinators; per-requirement confidence; evaluation criteria,
 * required documents, a three-language scope summary and an overall extraction
 * confidence (R10); the source-as-data rule. The Uzbek and Russian label
 * guidance and the importance scale are unchanged.
 *
 * v6: the key vocabulary taught and offered is the active catalogue from the
 * database (operators' keys included, deactivated ones left out) rather than
 * the fixed canonical list.
 *
 * v8: the profile's scalar keys, record entities and record fields are offered
 * as enums in the output schema (each with a free escape), so a tree names what
 * a vendor profile can answer.
 *
 * v9: what a tree can check — no filters on prose fields, a degree as
 * `academic_degree_level`, regions as the document names them in a country
 * filter, knowledge and skills as a declared yes or no.
 *
 * v10: a criterion no tree can check still goes in as a declared yes or no,
 * and stated preferences are kept (v9 was read as leave them out: 48 rows of
 * ten notices fell to 37).
 *
 * v11 (M3 Notes): each criterion's tier (gate, minimum, graded, strategic) and
 * ambiguity flags; the two value bases of a project (consulting_value,
 * project_value) with `value` only for an unclear basis; roles, sectors,
 * subsectors and services as codes, `lead` derived from the firm's role; the
 * selection's own rules (JV, one EOI, submission language, experts at
 * shortlisting) as `tenderRules`.
 *
 * v12: alternative kinds of work as one listed filter (one count over all of
 * them), uncoded work as a description filter the similarity check reads, the
 * yes/no rules as yes, no or not_stated, and worked examples that name no
 * real tender.
 *
 * v13: the EOI's language only from a sentence about the EOI or proposal,
 * never from the deliverables' (ten-notice check of v12: one notice took
 * Azerbaijani from "the Inception Report shall also be provided in it").
 *
 * v14 (test profiles against 45 open tenders): pending_litigation is "some is
 * pending" — the inverted == true failed every firm without litigation;
 * nationality is decided by the engine from the bidder's country; a bank
 * registration is a registrations record with its system code.
 *
 * v15 (eight sample RFPs and Terms of Reference, Moldova to Tajikistan): a
 * position's profile — code, team group, key or non-key, origin, team leader,
 * points, education, general and specific years, similar assignments,
 * languages. The points sit in the Data Sheet and the requirements in the
 * Terms of Reference, so each part returns what it states and the read path
 * joins them (domain `selectDisplayPositions`).
 *
 * v16: on Anthropic's API the full answer is asked in three requests over the
 * same text (requirements, positions, selection), each told what the others
 * read, because the API refuses the one schema that held them all
 * (`EXTRACTION_ANSWERS`). The system prompt is unchanged; in the tree's
 * schema `all` and `any` are one object, and the model writes what it wrote.
 *
 * v17: a condition with no number is a criterion (solvency, financial
 * soundness shown by audited statements, ESHS experience), written as a yes or
 * no with no number the text does not state, and every row of a criteria table
 * a bidder must meet is returned. v16 dropped what had no threshold: three EBRD
 * Section IV tables read three times each gave 70 of 96 rows, solvency in none
 * of nine readings and audited statements in one; v17 gave 62 of 64 rows in two
 * readings each, and six World Bank Terms of Reference the same rows as before
 * (2026-12-03).
 *
 * v18: a threshold stated per lot is one criterion, an `any` with a child per
 * lot and per priced combination, and the digits win over the words. v17 wrote
 * Lot 1's amount alone ("USD 2,700,000" of "Lot 1 2.7m; Lot 2 1.8m; both
 * 4.5m"), wrong for a bidder on Lot 2; v18 wrote all three in each of the 20
 * lot rows its readings returned (EBRD-43048406, 2026-12-03).
 *
 * v19: a document that names its positions and leaves the consultant free to
 * add non-key experts of its own lists those positions as key. Two copies of
 * one Terms of Reference (samples 07 and 09, same text re-typeset) were read
 * yes and not stated; v19 read both yes in two readings each (2026-12-04).
 *
 * v20: a position's input given in working days is returned as days
 * (`personDays`, made person-months at 22 a month), and a table's row number
 * or a section number is no position code. Samples 08 and 15 state inputs in
 * days and lost them; 05 and 17 had their row numbers shown as codes (2026-12-04).
 */
export const PROMPT_VERSION = 'v20';

/** Distinct catalogues kept; the vocabulary changes only when operators edit it. */
const MAX_CACHED_PROMPTS = 8;
const prompts = new Map<string, string>();

/**
 * The system prompt for one key catalogue. It is sent with a cache
 * breakpoint, so every extraction after the first under the same catalogue
 * reads it instead of paying for it; an operator's vocabulary edit starts a
 * new cached prefix. Anything per call — the source, excluded keys, the
 * publication year, the taxonomy's role list — goes in the user turn or the
 * output schema.
 */
export function extractionSystemPrompt(catalogue: KeyCatalogue = DEFAULT_KEY_CATALOGUE): string {
  const fingerprint = JSON.stringify(catalogue);
  const cached = prompts.get(fingerprint);
  if (cached !== undefined) {
    return cached;
  }
  const prompt = [
    READING_SECTION,
    grammarSection(catalogue),
    TIER_SECTION,
    CODES_SECTION,
    TENDER_RULES_SECTION,
    LABELS_SECTION,
    EXPERTS_SECTION,
    MODULE_ONE_SECTION,
    CLOSING_SECTION,
  ].join('\n\n');
  if (prompts.size >= MAX_CACHED_PROMPTS) {
    prompts.clear();
  }
  prompts.set(fingerprint, prompt);
  return prompt;
}

/** The prompt under the seeded vocabulary. */
export const EXTRACTION_SYSTEM_PROMPT = extractionSystemPrompt();
