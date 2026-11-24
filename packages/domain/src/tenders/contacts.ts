import type { ContactTier, EmailSource, NoticeSource } from '@pintell/contracts';

import { extractBodyContacts } from './body-contacts.js';
import {
  CONTACT_TIER_PRIORITY,
  blankContact,
  contactConfidence,
  normaliseWebsite,
  type Contact,
  type RankedContact,
} from './contact-types.js';
import type { EsrsContact } from './esrs.js';
import { nameKey, samePerson } from './names.js';
import { teamLeadKey, teamLeadUrlSlug, type ProfessionalLink } from './team-leads.js';
import { nonEmpty, tidy } from './text.js';

/**
 * Every person a bidder can reach about a notice, in three tiers ranked by
 * source strength rather than job title:
 *
 * 1. `notice` — the notice's own contact fields, published as fact (filled on
 *    99.9% of opportunity notices, on no award notice).
 * 2. `body` — the address block read out of the notice prose; can be wrong, and
 *    holds the submission address on more than half the notices.
 * 3. `bank` — the project's bank staff (World Bank task team leaders, ADB's
 *    project officer), accountable for the project rather than this notice:
 *    the last door to knock on.
 *
 * Roles ("the state's responsible officer" versus "who published the notice")
 * are not separable in the data — on OP00456662 they are one human at two
 * addresses — so tiers say where a detail came from and the reader judges.
 */

/** The notice's contact columns, as mirrored. */
export interface NoticeContactFields {
  readonly name?: string | null;
  readonly organization?: string | null;
  readonly email?: string | null;
  readonly phone?: string | null;
  readonly address?: string | null;
  readonly country?: string | null;
  readonly website?: string | null;
}

/**
 * A stored team-lead profile (what packages/ai enrichment found by web search),
 * matched to the feed by folded name.
 */
export interface TeamLeadEnrichment {
  readonly name: string;
  readonly title?: string | null;
  readonly unit?: string | null;
  readonly countryOffice?: string | null;
  readonly workEmail?: string | null;
  readonly emailSource?: EmailSource | null;
  readonly profileUrl?: string | null;
  readonly links?: readonly ProfessionalLink[];
}

export interface ContactsInput {
  readonly fields: NoticeContactFields | null;
  /** The flattened notice body (`htmlToText`). */
  readonly bodyText?: string | null;
  /** Team lead names in feed order (see `splitTeamLeadNames`). */
  readonly teamLeads?: readonly string[];
  readonly enrichment?: readonly TeamLeadEnrichment[];
  readonly esrsContacts?: readonly EsrsContact[];
  /** The bank the project's staff work for; the World Bank when not stated. */
  readonly bank?: NoticeSource;
}

/** The organisation a bank's own staff belong to, as it names itself. */
const BANK_ORGANIZATIONS: Readonly<Record<NoticeSource, string | null>> = {
  worldbank: 'World Bank',
  adb: 'Asian Development Bank',
  ebrd: 'European Bank for Reconstruction and Development',
  aiib: 'Asian Infrastructure Investment Bank',
  isdb: 'Islamic Development Bank',
  afdb: 'African Development Bank',
  iadb: 'Inter-American Development Bank',
  // A marketplace or a gazette publishes others' notices: no staff of its own.
  ungm: null,
  ec: null,
  ted: null,
  grantsgov: null,
  // A funder we do not sync publishes no staff list, so it has no name to lend a row.
  other: null,
};

export interface ContactGroup {
  readonly tier: ContactTier;
  readonly priority: number;
  readonly contacts: readonly RankedContact[];
}

export interface ContactSet {
  readonly groups: readonly ContactGroup[];
  readonly total: number;
}

/** Tier 1, or null when the notice publishes no name, address, phone or organisation. */
export function primaryContact(fields: NoticeContactFields | null): Contact | null {
  if (fields === null) {
    return null;
  }
  const name = nonEmpty(fields.name);
  const email = nonEmpty(fields.email);
  const phone = nonEmpty(fields.phone);
  const organization = nonEmpty(fields.organization);
  if (name === null && email === null && phone === null && organization === null) {
    return null;
  }
  const address = nonEmpty(tidy(fields.address ?? ''));
  return {
    ...blankContact('notice', 'notice_fields'),
    name,
    organization,
    email,
    phone,
    address,
    country: nonEmpty(fields.country),
    website: normaliseWebsite(fields.website),
  };
}

const digits = (value: string | null): string => (value ?? '').replace(/\D/g, '');

/**
 * Drops what tier 1 already says and flags what merely repeats its person: a
 * second address for the same person is worth showing, a second card is not.
 * The block usually repeats the published phone, written differently; a repeat
 * is not a second way to call anyone.
 */
export function dedupeAgainstPrimary(
  found: readonly Contact[],
  primary: Contact | null,
): Contact[] {
  if (primary === null) {
    return [...found];
  }
  const known = new Set(primary.email === null ? [] : [primary.email.toLowerCase()]);
  const primaryPhone = digits(primary.phone);
  const kept: Contact[] = [];
  for (const contact of found) {
    const fresh = [contact.email, ...contact.alternateEmails].filter(
      (address): address is string => address !== null && !known.has(address.toLowerCase()),
    );
    const phone =
      contact.phone !== null && digits(contact.phone) !== primaryPhone ? contact.phone : null;
    if (fresh.length === 0 && phone === null) {
      continue;
    }
    fresh.forEach((address) => known.add(address.toLowerCase()));
    kept.push({
      ...contact,
      email: fresh[0] ?? null,
      alternateEmails: fresh.slice(1),
      phone,
      sameAsPrimary:
        contact.name !== null && primary.name !== null && samePerson(contact.name, primary.name),
    });
  }
  return kept;
}

/**
 * One tier-3 row. The ESRS was printed by the World Bank about this project, so
 * where it and a web search disagree it wins on title and address; the search
 * keeps what it alone carries (country office, profile page, links).
 */
function bankContact(
  name: string,
  published: EsrsContact | undefined,
  found: TeamLeadEnrichment | undefined,
  bank: NoticeSource,
): Contact {
  const publishedEmail = published?.email ?? null;
  const foundEmail = nonEmpty(found?.workEmail);
  // An ESRS address was printed by the Bank about this project: seen, not derived.
  const emailSource =
    publishedEmail !== null
      ? 'verified'
      : foundEmail === null
        ? null
        : (found?.emailSource ?? null);
  return {
    ...blankContact('bank', published === undefined ? 'project_feed' : 'project_esrs'),
    name,
    role: published?.title ?? nonEmpty(found?.title),
    organization: nonEmpty(found?.unit) ?? BANK_ORGANIZATIONS[bank],
    country: nonEmpty(found?.countryOffice),
    email: publishedEmail ?? foundEmail,
    // Only the older ESRS template carries a phone: the first this tier can show.
    phone: published?.phone ?? null,
    emailSource,
    website: normaliseWebsite(found?.profileUrl),
    links: found?.links ?? [],
    teamLeadSlug: found === undefined ? null : teamLeadUrlSlug(teamLeadKey(name)),
  };
}

/**
 * Tier 3. The feed decides who is in it and in what order — it is the only
 * source that says "these people are accountable for this project". The ESRS
 * and the enrichment only fill rows in, matched on the folded name. A person
 * the ESRS names and the feed does not is appended, not dropped: two
 * publications of different ages, and the newer may know one more name.
 */
export function bankContacts(
  teamLeads: readonly string[],
  esrsContacts: readonly EsrsContact[] = [],
  enrichment: readonly TeamLeadEnrichment[] = [],
  bank: NoticeSource = 'worldbank',
): Contact[] {
  const fromEsrs = new Map<string, EsrsContact>();
  for (const row of esrsContacts) {
    const key = nameKey(row.name);
    if (!fromEsrs.has(key)) {
      fromEsrs.set(key, row);
    }
  }
  const found = new Map(enrichment.map((entry) => [nameKey(entry.name), entry]));
  const used = new Set<string>();
  const contacts: Contact[] = [];
  for (const raw of teamLeads) {
    const name = tidy(raw);
    const key = nameKey(name);
    if (name === '' || used.has(key)) {
      continue;
    }
    used.add(key);
    contacts.push(bankContact(name, fromEsrs.get(key), found.get(key), bank));
  }
  for (const [key, row] of fromEsrs) {
    if (!used.has(key)) {
      contacts.push(bankContact(row.name, row, found.get(key), bank));
    }
  }
  return contacts;
}

/** The full, priority-ordered contact set for one notice; empty tiers are omitted. */
export function buildContacts(input: ContactsInput): ContactSet {
  const primary = primaryContact(input.fields);
  const tiers: readonly (readonly [ContactTier, readonly Contact[]])[] = [
    ['notice', primary === null ? [] : [primary]],
    ['body', dedupeAgainstPrimary(extractBodyContacts(input.bodyText), primary)],
    ['bank', bankContacts(input.teamLeads ?? [], input.esrsContacts, input.enrichment, input.bank)],
  ];
  const groups = tiers
    .filter(([, contacts]) => contacts.length > 0)
    .map(([tier, contacts]) => ({
      tier,
      priority: CONTACT_TIER_PRIORITY[tier],
      contacts: contacts.map((contact) => ({ ...contact, confidence: contactConfidence(contact) })),
    }));
  return { groups, total: groups.reduce((sum, group) => sum + group.contacts.length, 0) };
}
