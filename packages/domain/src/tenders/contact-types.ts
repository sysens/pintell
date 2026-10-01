import type { ContactOrigin, ContactPurpose, ContactTier, EmailSource } from '@pintell/contracts';

import type { ProfessionalLink } from './team-leads.js';

export type { ContactOrigin, ContactPurpose };

/**
 * One reachable person (or role mailbox) attached to a notice. `origin` says
 * where each detail was read from — published fact, prose read by this module,
 * or a derivation — and is never collapsed into one flag: the UI must be able
 * to say which it is showing. `purpose` is what the surrounding sentence said
 * the address is for.
 */
export interface Contact {
  readonly tier: ContactTier;
  readonly origin: ContactOrigin;
  readonly name: string | null;
  readonly role: string | null;
  readonly organization: string | null;
  readonly email: string | null;
  /** Further addresses for the same person, in publication order. */
  readonly alternateEmails: readonly string[];
  readonly phone: string | null;
  readonly address: string | null;
  readonly country: string | null;
  /** An http(s) URL, or null — a bare "www.pmu.uz" is completed, anything else dropped. */
  readonly website: string | null;
  readonly purpose: ContactPurpose | null;
  /** The borrower's own words that introduced the address, so the UI can quote them. */
  readonly context: string | null;
  /** True when this tier-2 entry is the tier-1 contact reached another way. */
  readonly sameAsPrimary: boolean;
  /**
   * Bank tier: `verified` when the address was seen printed (in the project's
   * ESRS — `origin: project_esrs` — or on a Bank page), `pattern` when derived
   * from the staff address pattern. Never presented the same way.
   */
  readonly emailSource: EmailSource | null;
  /** Bank tier: the stored team-lead profile's URL slug, when one exists. */
  readonly teamLeadSlug: string | null;
  readonly links: readonly ProfessionalLink[];
}

/** A contact as `buildContacts` returns it, with how likely it reaches the right person. */
export interface RankedContact extends Contact {
  readonly confidence: number;
}

/** Ordering and badge rank: lower is stronger. By source strength, not by job title. */
export const CONTACT_TIER_PRIORITY: Readonly<Record<ContactTier, number>> = {
  notice: 1,
  body: 2,
  bank: 3,
};

/**
 * How likely an entry reaches the right person, 0..1. Product decisions that
 * encode the provenance order the tiers already state — published as fact,
 * then read out of prose, then derived — plus the two figures the legacy
 * enrichment gave a Bank address: 0.9 when seen printed, 0.5 when derived.
 */
export const CONTACT_CONFIDENCE = {
  /** The notice's own contact fields. */
  published: 0.95,
  /** A body address filed under the person its local part names (or a named person's phone). */
  bodyNamed: 0.8,
  /** A body address nobody was named for. */
  bodyUnnamed: 0.6,
  /** A Bank address printed in the ESRS or on a Bank page, or an ESRS phone. */
  bankPrinted: 0.9,
  /** A Bank address derived from the staff pattern. */
  bankPattern: 0.5,
  /** A name with no address and no phone. */
  unreachable: 0.1,
} as const;

export function blankContact(tier: ContactTier, origin: ContactOrigin): Contact {
  return {
    tier,
    origin,
    name: null,
    role: null,
    organization: null,
    email: null,
    alternateEmails: [],
    phone: null,
    address: null,
    country: null,
    website: null,
    purpose: null,
    context: null,
    sameAsPrimary: false,
    emailSource: null,
    teamLeadSlug: null,
    links: [],
  };
}

/** A name with no address or phone is context, not a door to knock on. */
export function isReachable(contact: Contact): boolean {
  return contact.email !== null || contact.phone !== null;
}

export function contactConfidence(contact: Contact): number {
  if (!isReachable(contact)) {
    return CONTACT_CONFIDENCE.unreachable;
  }
  switch (contact.tier) {
    case 'notice':
      return CONTACT_CONFIDENCE.published;
    case 'body':
      return contact.name === null ? CONTACT_CONFIDENCE.bodyUnnamed : CONTACT_CONFIDENCE.bodyNamed;
    case 'bank':
      return contact.email !== null && contact.emailSource !== 'verified'
        ? CONTACT_CONFIDENCE.bankPattern
        : CONTACT_CONFIDENCE.bankPrinted;
  }
}

/**
 * A website as an absolute http(s) URL: upstream often writes "www.pmu.uz",
 * which is completed; anything that is not a web address (a `javascript:`
 * URL, prose) is dropped rather than rendered as a link.
 */
export function normaliseWebsite(raw: string | null | undefined): string | null {
  const text = (raw ?? '').trim();
  if (text === '') {
    return null;
  }
  const candidate = /^https?:\/\//i.test(text)
    ? text
    : /^[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+(?:[/?#]\S*)?$/u.test(text)
      ? `https://${text}`
      : null;
  if (candidate === null || !URL.canParse(candidate)) {
    return null;
  }
  const url = new URL(candidate);
  return url.hostname.includes('.') ? url.href : null;
}
