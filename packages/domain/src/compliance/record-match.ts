import {
  LEAD_ROLES,
  sectorOfSubsector,
  type ProfileRecord,
  type RecordFilter,
  type UnknownReason,
  type Verdict,
} from '@pintell/contracts';

import { compareOperands, textEquality, UNDECIDED, type Comparison } from './compare.js';
import type { EvaluationContext } from './evaluate.js';
import { kleeneAnd } from './kleene.js';
import type { FxConversion } from './money.js';
import { thresholdOperand, toOperand, type Operand } from './operand.js';
import { isSemanticField, matchRecordText } from './record-text.js';
import { similarityKey } from './similarity-key.js';
import type { TextMatch } from './text-match.js';

export interface RecordOutcome {
  readonly verdict: Verdict;
  readonly reasons: readonly UnknownReason[];
  readonly missingFields: readonly string[];
  readonly conversions: readonly FxConversion[];
}

/** The two value bases a project carries (M3 §3: never merged). */
const VALUE_BASES = ['consulting_value', 'project_value'] as const;

function own(record: ProfileRecord, key: string): ProfileRecord[string] | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}

/** A record's value for a filter field, with `lead` derived from the firm's role. */
function fieldOperand(record: ProfileRecord, field: string): Operand | null {
  if (field === 'lead' && !Object.hasOwn(record, 'lead')) {
    const role = own(record, 'firm_role');
    return typeof role === 'string' && role.trim() !== ''
      ? { type: 'boolean', value: (LEAD_ROLES as readonly string[]).includes(role.trim()) }
      : null;
  }
  return toOperand(own(record, field));
}

const MATCH_ORDER: readonly TextMatch[] = ['match', 'undecided', 'mismatch'];

/** A record's text, or each of its listed codes, against any of the codes asked for. */
function textAgainst(field: string, declared: Operand, required: readonly string[]): TextMatch {
  if (declared.type === 'text') {
    const matches = required.map((code) => matchRecordText(field, declared.value, code));
    return MATCH_ORDER.find((match) => matches.includes(match)) ?? 'mismatch';
  }
  // A list of subsectors holds a sector when one of them belongs to it.
  const held =
    declared.type === 'set' &&
    declared.values.some((value) =>
      required.some(
        (code) =>
          matchRecordText(field, value, code) === 'match' || sectorOfSubsector(value) === code,
      ),
    );
  return held ? 'match' : isSemanticField(field) ? 'undecided' : 'mismatch';
}

function compareField(
  field: string,
  declared: Operand,
  filter: RecordFilter,
  context: EvaluationContext,
): Comparison {
  if (Array.isArray(filter.value)) {
    // Alternatives are codes: only "one of" or "none of" means anything.
    return declared.type === 'text' || declared.type === 'set'
      ? textComparison(filter.op, textAgainst(field, declared, filter.value))
      : UNDECIDED;
  }
  const required = thresholdOperand(filter.value, undefined);
  // Text in a record is read as its field calls for: regions, codes, prose (record-text.ts).
  if ((declared.type === 'text' || declared.type === 'set') && required.type === 'text') {
    return textComparison(filter.op, textAgainst(field, declared, [required.value]));
  }
  return compareOperands(filter.op, declared, required, { fx: context.fx });
}

const UNCLEAR: Comparison = { verdict: 'unknown', reason: 'value_basis_unclear', conversions: [] };
const SIMILARITY: Comparison = {
  verdict: 'unknown',
  reason: 'similarity_undecided',
  conversions: [],
};

/** An open text question (sector, services, prose) is one a reader can answer. */
function textComparison(op: RecordFilter['op'], match: TextMatch): Comparison {
  const comparison = textEquality(op, match);
  return comparison.verdict === 'unknown' && comparison.reason === null ? SIMILARITY : comparison;
}

function settles(comparison: Comparison, op: RecordFilter['op'], upper: boolean): boolean {
  const rising = op === '>=' || op === '>';
  const falling = op === '<=' || op === '<';
  // The consulting contract is the lower bound of the project; the project the upper.
  const pass = upper ? falling : rising;
  return (
    (pass && comparison.verdict === 'satisfied') ||
    (!pass && (rising || falling) && comparison.verdict === 'failed')
  );
}

/**
 * `value` names an amount without saying of what. Both bases are tried: one
 * verdict for both is definite, two different ones leave the criterion open.
 * With one basis known, a project costs at least its consulting contract, so
 * "at least X" met by the contract, or missed by the whole project, is still
 * decided. A record holding only the old basis-less `value` cannot tell.
 */
function valueComparison(
  record: ProfileRecord,
  filter: RecordFilter,
  context: EvaluationContext,
): Comparison | null {
  const [low, high] = VALUE_BASES.map((basis) => {
    const operand = toOperand(own(record, basis));
    return operand === null ? null : compareField('value', operand, filter, context);
  });
  if (low === undefined || high === undefined || (low === null && high === null)) {
    const legacy = toOperand(own(record, 'value'));
    if (legacy === null) {
      return null;
    }
    const result = compareField('value', legacy, filter, context);
    return result.verdict === 'unknown' || context.strictValueBasis !== true
      ? result
      : { ...UNCLEAR, conversions: result.conversions };
  }
  const conversions = [...(low?.conversions ?? []), ...(high?.conversions ?? [])];
  const known = low ?? high;
  if (known?.verdict === 'unknown') {
    return { ...known, conversions };
  }
  if (low !== null && high !== null) {
    return low.verdict === high.verdict ? { ...low, conversions } : { ...UNCLEAR, conversions };
  }
  if (known !== null && settles(known, filter.op, high !== null)) {
    return { ...known, conversions };
  }
  return { ...UNCLEAR, conversions };
}

/** A record whose validity ended before the tender's year (`valid_until_year`). */
function lapsed(record: ProfileRecord, referenceYear: number | null): boolean {
  const until = own(record, 'valid_until_year');
  return referenceYear !== null && typeof until === 'number' && until < referenceYear;
}

/** Whether one record meets every filter, in three values. */
export function matchRecord(
  record: ProfileRecord,
  filters: readonly RecordFilter[],
  context: EvaluationContext,
): RecordOutcome {
  const verdicts: Verdict[] = [];
  const reasons: UnknownReason[] = [];
  const missingFields: string[] = [];
  const conversions: FxConversion[] = [];
  for (const filter of filters) {
    let comparison: Comparison | null;
    if (filter.field === 'value') {
      comparison = valueComparison(record, filter, context);
    } else {
      const declared = fieldOperand(record, filter.field);
      comparison = declared === null ? null : compareField(filter.field, declared, filter, context);
    }
    if (comparison === null) {
      verdicts.push('unknown');
      reasons.push('missing_record_fields');
      const basisFields = context.strictValueBasis === true ? VALUE_BASES : ['value'];
      missingFields.push(...(filter.field === 'value' ? basisFields : [filter.field]));
      continue;
    }
    if (
      comparison.reason === 'similarity_undecided' &&
      filter.op === '==' &&
      context.similarRecords?.has(similarityKey(filters, record)) === true
    ) {
      // A reader judged this record the similar work asked for (never the reverse).
      comparison = { verdict: 'satisfied', reason: null, conversions: [] };
    }
    verdicts.push(comparison.verdict);
    conversions.push(...comparison.conversions);
    if (comparison.verdict === 'unknown' && comparison.reason !== null) {
      reasons.push(comparison.reason);
    }
  }
  // A record with no filters is simply counted; an empty conjunction here is
  // "no condition", not the malformed empty group `kleeneAnd` refuses.
  const verdict = verdicts.length === 0 ? 'satisfied' : kleeneAnd(verdicts);
  if (verdict === 'satisfied' && lapsed(record, context.referenceYear ?? null)) {
    // A certificate past its validity proves nothing now; renewed, it would (M3 §2).
    return { verdict: 'unknown', reasons: ['stale_fact'], missingFields: [], conversions };
  }
  return verdict === 'unknown'
    ? { verdict, reasons, missingFields, conversions }
    : { verdict, reasons: [], missingFields: [], conversions };
}
