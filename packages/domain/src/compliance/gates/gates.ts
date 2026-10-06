import type {
  Gate,
  GateKind,
  GateReason,
  NoticeSource,
  OrganizationKind,
  ProfileRecord,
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
  readonly tenderRules: TenderRulesDraft | null;
}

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
    if (text(active.registration_id) === '' && !isVerifiedRecord(active)) {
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

/** The firm's own declaration; sanctions screening (when run) refines it. */
function debarmentGate(capability: VendorCapability): Gate {
  const declared = capability.scalars.not_debarred;
  if (declared === true) {
    return gate('debarment', 'satisfied', 'declared_clear');
  }
  return declared === false
    ? gate('debarment', 'failed', 'declared_debarred')
    : gate('debarment', 'unknown', 'not_declared');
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
    rules.jvEvaluation !== null && !rules.ambiguityFlags.includes('jv_application_unclear');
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
export function systemGates(input: GateInput): Gate[] {
  const firm = input.bidderKind !== 'individual';
  const gates: (Gate | null)[] = [
    deadlineGate(input.deadlineAt, input.now),
    firm ? eligibilityGate(input.bank, input.capability) : null,
    firm ? registrationGate(input.bank, input.capability, input.now) : null,
    languageGate(input.capability, input.tenderRules),
    debarmentGate(input.capability),
    jvGate(input.tenderRules),
  ];
  return gates.filter((entry): entry is Gate => entry !== null);
}
