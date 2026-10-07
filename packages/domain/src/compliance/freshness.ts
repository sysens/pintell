import type {
  ProfileRecord,
  ProfileValue,
  StaleFactKind,
  VendorCapability,
} from '@pintell/contracts';

/**
 * How long a registration check stands (M3 §2: "ro'yxatdan o'tish holati har
 * oy"): a bank can suspend an account, so a check older than this is a claim
 * again until the firm looks once more.
 */
export const REGISTRATION_CHECK_DAYS = 31;

/** Audited statements of a year are due by mid-year: ask for them from July. */
const STATEMENTS_DUE_MONTH = 6;

const DAY_MS = 86_400_000;

/** One fact of the profile past its freshness window, and what it is about. */
export interface StaleFact {
  readonly kind: StaleFactKind;
  /** The system, certificate, year or contract the firm should look at. */
  readonly subject: string;
}

function text(value: ProfileValue | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

function records(capability: VendorCapability, entity: string): readonly ProfileRecord[] {
  return capability.collections[entity] ?? [];
}

/** Whether a registration check (`checked_at`, `YYYY-MM-DD`) is older than its window. */
export function registrationCheckStale(record: ProfileRecord, now: Date): boolean {
  const checked = Date.parse(`${text(record.checked_at)}T00:00:00Z`);
  // A check dated in the future is a typo, not a fresh check.
  return (
    Number.isNaN(checked) ||
    checked > now.getTime() ||
    now.getTime() - checked > REGISTRATION_CHECK_DAYS * DAY_MS
  );
}

/**
 * What the profile says that time has overtaken (M3 §2 "Yangilanish"): an
 * active registration not checked within a month, a certificate past its
 * validity, the last complete year's turnover once statements are due, a
 * contract still "ongoing" after the year it was to end. Each is stale, not
 * wrong: the engine reads it as `unknown`, and the weekly reminder asks.
 */
export function staleFacts(capability: VendorCapability, now: Date): StaleFact[] {
  const year = now.getUTCFullYear();
  const stale: StaleFact[] = [];
  for (const record of records(capability, 'registrations')) {
    if (text(record.status) === 'active' && registrationCheckStale(record, now)) {
      stale.push({ kind: 'registration_check', subject: text(record.system) });
    }
  }
  for (const record of records(capability, 'certificates')) {
    const until = record.valid_until_year;
    if (typeof until === 'number' && until < year) {
      const name = text(record.code) || text(record.name);
      stale.push({ kind: 'certificate_expired', subject: name });
    }
  }
  const turnover = records(capability, 'turnover');
  const lastYear = year - 1;
  const hasLastYear = turnover.some((record) => record.year === lastYear);
  if (turnover.length > 0 && !hasLastYear && now.getUTCMonth() >= STATEMENTS_DUE_MONTH) {
    stale.push({ kind: 'turnover_missing', subject: String(lastYear) });
  }
  for (const record of records(capability, 'contracts')) {
    const ends = record.completed_year;
    if (text(record.status) === 'ongoing' && typeof ends === 'number' && ends < year) {
      const name = text(record.contract_number) || text(record.title);
      stale.push({ kind: 'contract_status', subject: name });
    }
  }
  return stale;
}
