import type { Contact, ContactGroup, NoticeLink, TorInfo } from '@pintell/contracts';
import {
  buildContacts,
  extractEsrsContacts,
  type RankedContact,
  torAvailability,
} from '@pintell/domain/tenders';

import type { ProjectContext } from '../projects/projects.service.js';
import {
  countryOrNull,
  emailOrNull,
  httpUrlOrNull,
  slugOrNull,
  textOrNull,
} from '../catalog/wire.js';
import type { NoticeDetailRow } from './tender-detail.repository.js';

function toContact(contact: RankedContact): Contact {
  return {
    name: textOrNull(contact.name, 300),
    role: textOrNull(contact.role, 300),
    organization: textOrNull(contact.organization, 500),
    email: emailOrNull(contact.email),
    alternateEmails: contact.alternateEmails.flatMap((address) => emailOrNull(address) ?? []),
    phone: textOrNull(contact.phone, 100),
    address: textOrNull(contact.address, 1000),
    country: countryOrNull(contact.country),
    website: httpUrlOrNull(contact.website),
    purpose: contact.purpose,
    context: textOrNull(contact.context, 500),
    origin: contact.origin,
    sameAsPrimary: contact.sameAsPrimary,
    emailSource: contact.emailSource,
    confidence: Math.min(1, Math.max(0, contact.confidence)),
    teamLeadSlug: slugOrNull(contact.teamLeadSlug),
    links: contact.links.flatMap((link) => {
      const url = httpUrlOrNull(link.url);
      return url === null ? [] : [{ url, kind: link.kind }];
    }),
  };
}

/**
 * The three tiers, strongest first (L-16): the notice's own contact fields,
 * the address block read out of its body, then the project's Bank team leads
 * — ordered by the feed, filled in from the mirrored ESRS and from stored
 * enrichment. Read from storage only: this never starts a lookup, so a lead
 * nobody has enriched renders as a bare name instead of making the page wait.
 */
export function contactGroups(
  row: NoticeDetailRow,
  bodyText: string,
  project: ProjectContext | null,
): ContactGroup[] {
  const set = buildContacts({
    fields: {
      name: row.contactName,
      organization: row.contactOrganization,
      email: row.contactEmail,
      phone: row.contactPhone,
      address: row.contactAddress,
      country: row.contactCountry,
      website: row.contactWebUrl,
    },
    bodyText,
    teamLeads: project?.teamLeadNames ?? [],
    enrichment: project?.enrichment ?? [],
    bank: project?.summary.source,
    esrsContacts: extractEsrsContacts(project?.esrsText),
  });
  return set.groups.map((group) => ({
    tier: group.tier,
    contacts: group.contacts.map(toContact),
  }));
}

/**
 * How to obtain the Terms of Reference (L-17), read from the notice text with
 * link targets kept. A link that is not http(s) is dropped. Without a link, a
 * ToR the bank's own form carries (`formTor`) is the answer: nothing is left
 * to request. Otherwise the address, then the mention.
 */
export function torInfo(bodyText: string, formTor: boolean): TorInfo {
  const found = torAvailability(bodyText);
  if (found.state === 'link') {
    const links: NoticeLink[] = found.links.flatMap((link) => {
      const url = httpUrlOrNull(link.url);
      return url === null ? [] : [{ url, kind: link.kind, context: link.context }];
    });
    if (links.length > 0) {
      return { state: 'link', links, email: emailOrNull(found.email) };
    }
  }
  if (formTor) {
    return { state: 'form' };
  }
  if (found.state === 'none') {
    return { state: 'none' };
  }
  const email = found.state === 'mention' ? null : emailOrNull(found.email);
  return email === null ? { state: 'mention' } : { state: 'email', email };
}
