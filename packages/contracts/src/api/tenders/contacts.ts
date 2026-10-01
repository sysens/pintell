import { z } from 'zod';

import {
  contactOriginSchema,
  contactPurposeSchema,
  noticeLinkKindSchema,
} from '../../enums/product.js';
import { contactTierSchema, emailSourceSchema } from '../../enums/tenders.js';
import { countrySchema, httpUrlSchema, slugSchema } from '../common.js';

/** A URL found in the notice body, with the borrower's wording around it. */
export const noticeLinkSchema = z.object({
  url: httpUrlSchema,
  kind: noticeLinkKindSchema,
  context: z.string().nullable(),
});
export type NoticeLink = z.infer<typeof noticeLinkSchema>;

/** A public professional link of a contact (profile page, publication list). */
export const profileLinkSchema = z.object({
  url: httpUrlSchema,
  kind: z.string().min(1).max(32),
});
export type ProfileLink = z.infer<typeof profileLinkSchema>;

/**
 * One reachable person. The same shape serves all three tiers; the fields a
 * tier cannot fill are null, and the enclosing group's `tier` decides how a
 * card renders. Professional information only — no personal accounts.
 */
export const contactSchema = z.object({
  name: z.string().nullable(),
  role: z.string().nullable(),
  organization: z.string().nullable(),
  /** As published; not guaranteed to be deliverable. */
  email: z.string().max(320).nullable(),
  alternateEmails: z.array(z.string().max(320)),
  phone: z.string().nullable(),
  address: z.string().nullable(),
  country: countrySchema.nullable(),
  website: httpUrlSchema.nullable(),
  purpose: contactPurposeSchema.nullable(),
  /** The notice's own sentence around the address, for a tooltip. */
  context: z.string().nullable(),
  origin: contactOriginSchema,
  /** Body tier: the notice's primary contact, reached at a different address. */
  sameAsPrimary: z.boolean(),
  /** Bank tier: whether the address was seen published or derived from the staff pattern. */
  emailSource: emailSourceSchema.nullable(),
  /** 0–1: how likely this entry reaches the right person. */
  confidence: z.number().min(0).max(1),
  /** Bank tier: the team lead's profile page, when one is stored. */
  teamLeadSlug: slugSchema.nullable(),
  links: z.array(profileLinkSchema),
});
export type Contact = z.infer<typeof contactSchema>;

/** Contacts of one tier. Groups arrive strongest first: notice, body, bank. */
export const contactGroupSchema = z.object({
  tier: contactTierSchema,
  contacts: z.array(contactSchema),
});
export type ContactGroup = z.infer<typeof contactGroupSchema>;

/**
 * How to obtain the Terms of Reference. Mostly read out of the notice text:
 * usually links, sometimes only an address to request it from, sometimes only
 * a promise that it exists. `form`: the bank's own notice page carries it (a
 * tab of its form, as ADB's), and its text is the opportunity's `terms`.
 */
export const torInfoSchema = z.discriminatedUnion('state', [
  z.object({ state: z.literal('form') }),
  z.object({
    state: z.literal('link'),
    links: z.array(noticeLinkSchema).min(1),
    /** An address to request it from as well, when the notice gives one. */
    email: z.string().max(320).nullable(),
  }),
  z.object({ state: z.literal('email'), email: z.string().min(1).max(320) }),
  z.object({ state: z.literal('mention') }),
  z.object({ state: z.literal('none') }),
]);
export type TorInfo = z.infer<typeof torInfoSchema>;

/**
 * Who to ask for the tender documents. Sent only while nothing readable is
 * held: pointing vendors at a borrower's inbox for a document we already have
 * would spread the address for nothing.
 */
export const documentRequestContactSchema = z.object({
  name: z.string().nullable(),
  organization: z.string().nullable(),
  email: z.string().max(320).nullable(),
  phone: z.string().nullable(),
  address: z.string().nullable(),
  website: httpUrlSchema.nullable(),
});
export type DocumentRequestContact = z.infer<typeof documentRequestContactSchema>;
