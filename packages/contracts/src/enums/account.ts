import { z } from 'zod';

import { type OrganizationKind, organizationKindSchema } from './platform.js';

/**
 * What a person registers as: a company (an organization of one or more
 * people) or an expert, an individual specialist working alone. Both are Clerk
 * organizations underneath, so product access, review and permissions work
 * the same way; an expert's organization has exactly one member.
 *
 * The type is never stored on its own: it is derived from the organization's
 * kind (`accountTypeOf`), so it cannot drift from what the vendor declared.
 */
export const ACCOUNT_TYPES = ['company', 'expert'] as const;
export const accountTypeSchema = z.enum(ACCOUNT_TYPES);
export type AccountType = z.infer<typeof accountTypeSchema>;

/** The organization kinds each account type may declare. */
export const ACCOUNT_KINDS: Readonly<Record<AccountType, readonly OrganizationKind[]>> = {
  company: ['firm', 'contractor'],
  expert: ['individual'],
};

/** A company's kind: never `individual`, which is the expert account. */
export const companyKindSchema = organizationKindSchema.exclude(['individual']);
export type CompanyKind = z.infer<typeof companyKindSchema>;

/**
 * The account type of an organization kind. An organization that has not
 * declared a kind yet (registered before account types, or mid-onboarding) is
 * a company: that was the only account there was.
 */
export function accountTypeOf(kind: OrganizationKind | null): AccountType {
  return kind === 'individual' ? 'expert' : 'company';
}

/** Whether `kind` may be declared by an account of `type`. */
export function kindFitsAccountType(kind: OrganizationKind, type: AccountType): boolean {
  return ACCOUNT_KINDS[type].includes(kind);
}
