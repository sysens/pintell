import type { CompanyKind, OrganizationOnboarding } from '@pintell/contracts';

import {
  companyFormSchema,
  expertFormSchema,
  type CompanyForm,
  type ExpertForm,
  type OnboardingField,
  VENDOR_DATA_CONSENT_VERSION,
} from './schema';
import { onboardingState } from './state';

const FIELDS: readonly OnboardingField[] = ['kind', 'country', 'consent'];

function isField(value: PropertyKey | undefined): value is OnboardingField {
  return FIELDS.some((field) => field === value);
}

export type Parsed<Form> = { ok: true; form: Form } | { ok: false; fields: OnboardingField[] };

function fieldsOf(issues: readonly { path: readonly PropertyKey[] }[]): OnboardingField[] {
  return [...new Set(issues.map((issue) => issue.path[0]).filter(isField))];
}

/** The company form: a company kind (never `individual`), the country and the consent. */
export function parseCompanyForm(form: FormData): Parsed<CompanyForm> {
  const parsed = companyFormSchema.safeParse({
    kind: form.get('kind'),
    country: form.get('country'),
    consent: form.get('consent'),
  });
  return parsed.success
    ? { ok: true, form: parsed.data }
    : { ok: false, fields: fieldsOf(parsed.error.issues) };
}

/** The expert form: the country and the consent; the kind is fixed. */
export function parseExpertForm(form: FormData): Parsed<ExpertForm> {
  const parsed = expertFormSchema.safeParse({
    country: form.get('country'),
    consent: form.get('consent'),
  });
  return parsed.success
    ? { ok: true, form: parsed.data }
    : { ok: false, fields: fieldsOf(parsed.error.issues) };
}

/** What a company's registration records on its Clerk organization. */
export function companyOnboarding(
  kind: CompanyKind,
  country: string,
  now: Date,
): OrganizationOnboarding {
  return {
    accountType: 'company',
    kind,
    country,
    consentedAt: now.toISOString(),
    consentVersion: VENDOR_DATA_CONSENT_VERSION,
  };
}

/** What an expert's registration records on the one-person organization. */
export function expertOnboarding(country: string, now: Date): OrganizationOnboarding {
  return {
    accountType: 'expert',
    kind: 'individual',
    country,
    consentedAt: now.toISOString(),
    consentVersion: VENDOR_DATA_CONSENT_VERSION,
  };
}

/** Longest organization name the vendor profile accepts. */
const NAME_MAX = 200;

/** The expert organization is named after the person: full name, else the e-mail's local part. */
export function expertOrganizationName(person: {
  fullName: string | null;
  email: string | null;
}): string {
  const name = person.fullName?.trim() ?? '';
  if (name !== '') {
    return name.slice(0, NAME_MAX);
  }
  const local = person.email?.split('@')[0]?.trim() ?? '';
  return local === '' ? 'Expert' : local.slice(0, NAME_MAX);
}

/** An organization the user belongs to, with what its onboarding recorded. */
export interface MembershipSummary {
  id: string;
  createdBy: string | null;
  metadata: object | null;
}

/** The Clerk calls expert registration needs; the server action passes Clerk itself. */
export interface ExpertRegistrationPort {
  person(userId: string): Promise<{ fullName: string | null; email: string | null }>;
  memberships(userId: string): Promise<readonly MembershipSummary[]>;
  /** Creates the organization capped at one membership, `createdBy` its admin. */
  createOrganization(input: {
    name: string;
    createdBy: string;
    onboarding: OrganizationOnboarding;
  }): Promise<string>;
  recordConsent(userId: string, organizationId: string, acceptedAt: string): Promise<void>;
}

/** The expert's organization, new or found from an earlier attempt. */
export interface ExpertRegistration {
  status: 'created';
  organizationId: string;
}

function ownExpertAccount(membership: MembershipSummary, userId: string): boolean {
  return (
    membership.createdBy === userId && onboardingState(membership.metadata).accountType === 'expert'
  );
}

/**
 * Registers an expert: one organization named after the person, which only
 * they can belong to. A member of a company may have one besides; the company
 * itself never changes type. Idempotent: a retry (say the browser failed to
 * switch to the new organization) finds the account made before instead of
 * creating a second one.
 */
export async function registerExpert(
  port: ExpertRegistrationPort,
  input: { userId: string; form: ExpertForm; now: Date },
): Promise<ExpertRegistration> {
  const { userId, form, now } = input;
  const memberships = await port.memberships(userId);
  const existing = memberships.find((membership) => ownExpertAccount(membership, userId));
  if (existing !== undefined) {
    return { status: 'created', organizationId: existing.id };
  }
  const name = expertOrganizationName(await port.person(userId));
  const organizationId = await port.createOrganization({
    name,
    createdBy: userId,
    onboarding: expertOnboarding(form.country, now),
  });
  await port.recordConsent(userId, organizationId, now.toISOString());
  return { status: 'created', organizationId };
}
