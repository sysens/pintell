import type {
  ConsultingAudience,
  Gate,
  GateKind,
  GateReason,
  NoticeSource,
  OrganizationKind,
  ProfileRecord,
  ScreeningResult,
  TenderRulesDraft,
  VendorCapability,
  Verdict,
} from '@pintell/contracts';

import { isVerifiedRecord, NO_FACT_OPTIONS, scalarFact } from '../facts.js';
import { registrationCheckStale } from '../freshness.js';
import { BANK_ELIGIBILITY, BANK_REGISTRATION } from './bank-members.js';
import { countryCode } from './countries.js';

/** What the system gates read: the notice, its rules, the profile and the clock. */
export interface GateInput {
  readonly bank: NoticeSource;
  readonly deadlineAt: Date | null;
  readonly now: Date;
  readonly capability: VendorCapability;
  /** An individual consultant has no country of incorporation or e-procurement account. */
  readonly bidderKind: OrganizationKind | null;
  /** Whom the notice invites; null when it does not say. */
  readonly audience?: ConsultingAudience | null | undefined;
  readonly tenderRules: TenderRulesDraft | null;
  /** The latest sanctions screening of the firm's names; null before the first one. */
  readonly screening?: GateScreening | null | undefined;
}

export interface GateScreening {
  readonly result: ScreeningResult;
  readonly checkedAt: Date;
}

/** A screening older than this no longer vouches for anything (M3 §2: "debarment … haftada bir"). */
export const SCREENING_FRESH_DAYS = 7;
const DAY_MS = 86_400_000;

function gate(kind: GateKind, verdict: Verdict, reason: GateReason, detail?: string): Gate {
  return { kind, verdict, reason, detail: detail ?? null };
}

function text(value: ProfileRecord[string] | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

function deadlineGate(deadlineAt: Date | null, now: Date): Gate {
  if (deadlineAt === null) {
    return gate('deadline', 'unknown', 'no_deadline');
  }
  const at = deadlineAt.toISOString();
  return deadlineAt.getTime() > now.getTime()
    ? gate('deadline', 'satisfied', 'open', at)
    : gate('deadline', 'failed', 'closed', at);
}

/**
 * The firm's country against the bank's rule. A country no list resolves is
 * the firm's to check, never a refusal; a country without the certificate that
 * proves it is a claim (M3 §4: no pass without evidence).
 */
function eligibilityGate(bank: NoticeSource, capability: VendorCapability): Gate {
  const rule = BANK_ELIGIBILITY[bank];
  if (rule.kind === 'unknown') {
    return gate('eligibility', 'unknown', 'bank_unknown');
  }
  const fact = scalarFact(capability, 'country_of_incorporation', NO_FACT_OPTIONS);
  const declared = typeof fact?.value === 'string' ? fact.value.trim() : '';
  if (fact === null || declared === '') {
    return gate('eligibility', 'unknown', 'country_missing');
  }
  const code = countryCode(declared);
  const eligible =
    code !== null && (rule.kind === 'open' ? !rule.held.has(code) : rule.members.has(code));
  if (!eligible) {
    return gate('eligibility', 'unknown', 'country_not_listed', declared);
  }
  if (!fact.verified) {
    return gate('eligibility', 'unknown', 'country_unverified', code);
  }
  return gate(
    'eligibility',
    'satisfied',
    rule.kind === 'open' ? 'open_to_all' : 'member_country',
    code,
  );
}

/**
 * The bank's e-procurement account (ADB CMS, EBRD ECEPP). Its id is the proof
 * the card asks for; a lapsed or missing account is open, not failed — a firm
 * can still register before the deadline.
 */
function registrationGate(
  bank: NoticeSource,
  capability: VendorCapability,
  now: Date,
): Gate | null {
  const system = BANK_REGISTRATION[bank];
  if (system === undefined) {
    return null;
  }
  const records = (capability.collections.registrations ?? []).filter(
    (record) => text(record.system) === system,
  );
  const active = records.find((record) => text(record.status) === 'active');
  if (active !== undefined) {
    // A typed account id is the firm's claim; the registration certificate proves it.
    if (!isVerifiedRecord(active)) {
      return gate('registration', 'unknown', 'registration_unverified', system);
    }
    // A bank can suspend an account: a check older than a month is a claim again.
    return registrationCheckStale(active, now)
      ? gate('registration', 'unknown', 'registration_stale', system)
      : gate('registration', 'satisfied', 'registered', system);
  }
  return records.some((record) => text(record.status) === 'expired')
    ? gate('registration', 'unknown', 'registration_lapsed', system)
    : gate('registration', 'unknown', 'not_registered', system);
}

/** The EOI's language against the languages the firm works in (a declaration, not a document). */
function languageGate(capability: VendorCapability, rules: TenderRulesDraft | null): Gate | null {
  const required = rules?.submissionLanguages ?? [];
  if (required.length === 0) {
    return null;
  }
  const detail = required.join(', ');
  const held = capability.scalars.working_languages;
  const codes = Array.isArray(held) ? held : typeof held === 'string' && held !== '' ? [held] : [];
  if (codes.length === 0) {
    return gate('language', 'unknown', 'languages_missing', detail);
  }
  return codes.some((code) => required.includes(code.trim().toLowerCase()))
    ? gate('language', 'satisfied', 'language_held', detail)
    : gate('language', 'failed', 'language_not_held', detail);
}

/**
 * The firm's own declaration, refined by the sanctions screening. A name that
 * comes close to a listed one holds the gate open for review — never "failed":
 * a fuzzy match is not a finding (M3 §5). Only the firm's own "I am debarred"
 * fails it. A recent clean screening backs the declaration.
 */
function debarmentGate(
  capability: VendorCapability,
  screening: GateScreening | null,
  now: Date,
): Gate {
  const declared = capability.scalars.not_debarred;
  if (declared === false) {
    return gate('debarment', 'failed', 'declared_debarred');
  }
  if (screening?.result === 'possible_match') {
    return gate('debarment', 'unknown', 'possible_sanction_match');
  }
  if (declared !== true) {
    return gate('debarment', 'unknown', 'not_declared');
  }
  const fresh =
    screening !== null &&
    now.getTime() - screening.checkedAt.getTime() <= SCREENING_FRESH_DAYS * DAY_MS;
  return gate('debarment', 'satisfied', fresh ? 'screened_clear' : 'declared_clear');
}

/** Whether the tender says how a JV is measured: an open rule is a letter to the client. */
function jvGate(rules: TenderRulesDraft | null): Gate | null {
  if (rules?.jvAllowed === false) {
    return gate('jv_rules', 'satisfied', 'jv_not_allowed');
  }
  if (rules?.jvAllowed !== true) {
    return null;
  }
  const clear =
    rules.jvEvaluation !== null &&
    !rules.ambiguityFlags.includes('jv_application_unclear') &&
    !rules.ambiguityFlags.includes('versions_conflict');
  return clear
    ? gate('jv_rules', 'satisfied', 'jv_rule_clear', rules.jvEvaluation ?? undefined)
    : gate('jv_rules', 'unknown', 'jv_rule_unclear', rules.jvEvaluation ?? undefined);
}

/**
 * The gates code checks before any criterion (M3 §4.1): deadline, eligible
 * country, registration, language, debarment and the JV rule. Only what the
 * notice and the profile state decide them; a gate the data cannot decide is
 * `unknown` with the reason the page turns into the next step.
 */
/**
 * Who may bid at all: a selection of individual consultants takes no firm,
 * and a firm selection no lone expert. Asked only when both sides are known.
 */
function bidderKindGate(
  audience: ConsultingAudience | null,
  bidderKind: OrganizationKind | null,
): Gate | null {
  if (audience === null || bidderKind === null) {
    return null;
  }
  if (audience === 'individual' && bidderKind !== 'individual') {
    return gate('bidder_kind', 'failed', 'individuals_only');
  }
  if (audience === 'firm' && bidderKind === 'individual') {
    return gate('bidder_kind', 'failed', 'firms_only');
  }
  return gate('bidder_kind', 'satisfied', 'bidder_kind_matches');
}

export function systemGates(input: GateInput): Gate[] {
  const firm = input.bidderKind !== 'individual';
  const gates: (Gate | null)[] = [
    deadlineGate(input.deadlineAt, input.now),
    bidderKindGate(input.audience ?? null, input.bidderKind),
    firm ? eligibilityGate(input.bank, input.capability) : null,
    firm ? registrationGate(input.bank, input.capability, input.now) : null,
    languageGate(input.capability, input.tenderRules),
    debarmentGate(input.capability, input.screening ?? null, input.now),
    jvGate(input.tenderRules),
  ];
  return gates.filter((entry): entry is Gate => entry !== null);
}
