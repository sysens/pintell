import { blankContact, type Contact, type ContactPurpose } from './contact-types.js';
import { nameTokens, samePerson } from './names.js';
import { EMAIL_RE, TOR_RE, cleanEmail } from './notice-links.js';
import { decodeEntities, tidy } from './text.js';

/**
 * Tier 2: the address block inside the notice body.
 *
 * Every notice ends with some form of "The address referred to above is: …
 * Attn: … E-mail: …", and it is not a copy of the contact fields. Over the live
 * focus feed 28 of 29 notices carried an e-mail in the body and 17 carried one
 * the field did not — on OP00459323 the field holds the unit's general address
 * while the body names the one bids are delivered to. The text arrives
 * flattened, so the labels below are the only structure left in the block.
 */

/**
 * Read from the sentence before an address, in order: a sentence that both
 * invites questions and names a delivery address is about delivery, because
 * getting the submission address wrong costs the bid.
 */
const PURPOSE_PATTERNS: readonly (readonly [ContactPurpose, RegExp])[] = [
  [
    'submission',
    /must\s+be\s+(?:delivered|submitted|sent|received)|shall\s+be\s+(?:delivered|submitted|sent)|expressions?\s+of\s+interest.{0,80}?(?:to|at)\b|(?:bids?|quotations?|proposals?|applications?)\b.{0,60}?(?:delivered|submitted|sent)|deliver(?:ed)?\s+(?:electronically\s+)?to|(?:receipt\s+and\s+)?submission\s+of/is,
  ],
  ['tor', TOR_RE],
  [
    'enquiry',
    /further\s+information|more\s+information|additional\s+information|clarification|inquir|enquir|questions?\s+(?:may|should|can)|obtained?\s+(?:at|from|through)/i,
  ],
];

const LABELS = String.raw`Attn|Attention|Address|Street|City|Country|Postal|Zip|Tel(?:ephone)?|Phone(?:\s+number)?|Mobile|Cell|Fax|E-?mail|Web\s*site|URL`;

const NAME_TOKEN = String.raw`(?:\p{Lu}[\p{L}\p{N}_'’\-]+|\p{Lu}\.(?:\p{Lu}\.)*)`;

/**
 * "Attn: Mr. Mirodil Khusanov - Project Coordinator", "To: Satori D.A. - PMU
 * Director". The honorific is dropped; initials are a name token because
 * several borrowers write surname first. The title admits no digits: the block
 * runs straight on into the street ("Project Coordinator 27, Nazim Hikmet
 * str."), and the house number is the only reliable mark of where it stopped.
 * Case-sensitive: lowercase "to" is everywhere in prose.
 */
const ATTN_RE = new RegExp(
  String.raw`\b(?:Attn|Attention|To|Contact\s+person|Contact)\s*[:.]\s*` +
    String.raw`(?:(?:Mr|Mrs|Ms|Miss|Dr|Eng|Ing|Prof|Sr|Sra)\.?\s+)?` +
    String.raw`(?<name>${NAME_TOKEN}(?:\s+${NAME_TOKEN}){0,3})` +
    String.raw`(?:\s*[,\-–—]\s*(?<role>\p{L}[\p{L}\s/&'’\-]{2,58}?))?` +
    String.raw`(?=\s*(?:${LABELS})\s*[:.]|[.;,]|\s+\d|\s*$)`,
  'gu',
);

/** A bracketed country code opens a number as often as a plus: "Tel: (99412) 5253449". */
const PHONE_RE = new RegExp(
  String.raw`\b(?:${LABELS})\s*[:.]?\s*(?<phone>[+(]?\d[\d\s()\-–./]{6,24}\d)`,
  'gi',
);

/** Words that make an "Attn:"/"To:" capture a label or an organisation, not a person. */
const NOT_PERSON_WORDS: ReadonlySet<string> = new Set([
  'the',
  'address',
  'above',
  'below',
  'following',
  'ministry',
  'unit',
  'agency',
  'department',
  'office',
  'project',
  'committee',
  'directorate',
  'bank',
  'company',
  'attention',
]);

/** How far after a name its details are collected: spans Attn…Address…Phone…E-mail, not the next block. */
const PERSON_WINDOW = 420;
/** How far back to read to decide what an address is for. */
const PURPOSE_CONTEXT = 200;
const CONTEXT_KEPT = 160;
const MAX_ROLE_LENGTH = 60;
const MAX_ROLE_WORDS = 7;

/**
 * Mailboxes that are a unit, not a person: kept (they are usually the
 * submission address) but never given a guessed name. Long hints match inside
 * the local part (`piuinsonprocurement`); short ones only as a whole token,
 * because as substrings they hit common names in the region — `mail` in
 * Ismail, `bid` in Abid.
 */
const ROLE_SUBSTRINGS: readonly string[] = [
  'procurement',
  'tender',
  'secretariat',
  'office',
  'admin',
  'contact',
];
const ROLE_TOKENS: ReadonlySet<string> = new Set([
  'bid',
  'bids',
  'info',
  'mail',
  'piu',
  'pmu',
  'pcu',
  'eoi',
]);

function localPart(email: string): string {
  return email.slice(0, email.lastIndexOf('@')).toLowerCase();
}

function isRoleAccount(email: string): boolean {
  const local = localPart(email);
  if (ROLE_SUBSTRINGS.some((hint) => local.includes(hint))) {
    return true;
  }
  return local.split(/[._\-+\d]+/).some((token) => ROLE_TOKENS.has(token));
}

/**
 * Whether an address in someone's block is theirs. A block routinely lists
 * several under one "Attn:" — OP00456662 signs off with the coordinator's unit
 * mailbox, his own address and a colleague's — so an address is kept only when
 * its local part names him (`m.xusanov` for Mirodil Khusanov) or it is a unit
 * mailbox. Anything else becomes its own nameless entry: the notice never said
 * whose it is.
 */
function belongsTo(email: string, name: string): boolean {
  return isRoleAccount(email) || samePerson(localPart(email).replace(/[._\-+\d]+/g, ' '), name);
}

function purposeOf(context: string): ContactPurpose | null {
  return PURPOSE_PATTERNS.find(([, pattern]) => pattern.test(context))?.[0] ?? null;
}

/** A title is a couple of words; anything longer is a sentence the pattern ran into. */
function cleanRole(raw: string | undefined): string | null {
  const role = tidy(raw ?? '').replace(/^[\s\-–—,.]+|[\s\-–—,.]+$/g, '');
  if (role === '' || role.length > MAX_ROLE_LENGTH || role.split(' ').length > MAX_ROLE_WORDS) {
    return null;
  }
  return role;
}

interface Anchor {
  readonly name: string;
  readonly role: string | null;
  readonly start: number;
  end: number;
  readonly emails: string[];
  phone: string | null;
}

function looksLikePerson(name: string): boolean {
  const tokens = [...nameTokens(name)];
  return (
    tokens.length > 0 &&
    !name
      .toLowerCase()
      .split(/\s+/)
      .some((word) => NOT_PERSON_WORDS.has(word))
  );
}

function findAnchors(text: string): Anchor[] {
  const anchors: Anchor[] = [];
  for (const match of text.matchAll(ATTN_RE)) {
    const name = tidy(match.groups?.name ?? '');
    if (!looksLikePerson(name)) {
      continue;
    }
    const role = cleanRole(match.groups?.role);
    anchors.push({
      name,
      role,
      start: match.index,
      end: match.index + match[0].length,
      emails: [],
      phone: null,
    });
  }
  // Each anchor owns the text up to the next one, capped so a name early in the
  // notice cannot claim addresses from its far end.
  anchors.forEach((anchor, index) => {
    const limit = anchors[index + 1]?.start ?? text.length;
    anchor.end = Math.min(limit, anchor.end + PERSON_WINDOW);
  });
  return anchors;
}

function ownerOf(anchors: readonly Anchor[], position: number): Anchor | undefined {
  return anchors.find((anchor) => anchor.start <= position && position < anchor.end);
}

/**
 * Reads the body's address block into contacts: named people first (they can be
 * addressed by name), then the addresses nobody was named for. An address is
 * read where it first appears, so it keeps the sentence that explains it.
 */
export function extractBodyContacts(rawText: string | null | undefined): Contact[] {
  if (!rawText) {
    return [];
  }
  const text = decodeEntities(rawText);
  const anchors = findAnchors(text);

  for (const match of text.matchAll(PHONE_RE)) {
    const owner = ownerOf(anchors, match.index);
    if (owner?.phone === null) {
      owner.phone = tidy(match.groups?.phone ?? '');
    }
  }

  const loose: Contact[] = [];
  const seen = new Set<string>();
  for (const match of text.matchAll(EMAIL_RE)) {
    const email = cleanEmail(match[0]);
    if (email === null || seen.has(email.toLowerCase())) {
      continue;
    }
    seen.add(email.toLowerCase());
    const owner = ownerOf(anchors, match.index);
    if (owner !== undefined && belongsTo(email, owner.name)) {
      owner.emails.push(email);
      continue;
    }
    const context = tidy(text.slice(Math.max(0, match.index - PURPOSE_CONTEXT), match.index));
    loose.push({
      ...blankContact('body', 'notice_body'),
      email,
      purpose: purposeOf(context),
      context: context === '' ? null : context.slice(-CONTEXT_KEPT),
    });
  }

  const named = anchors
    // A name with only a phone is common enough, and still reachable.
    .filter((anchor) => anchor.emails.length > 0 || anchor.phone !== null)
    .map((anchor): Contact => ({
      ...blankContact('body', 'notice_body'),
      name: anchor.name,
      role: anchor.role,
      email: anchor.emails[0] ?? null,
      alternateEmails: anchor.emails.slice(1),
      phone: anchor.phone,
      purpose: purposeOf(
        tidy(text.slice(Math.max(0, anchor.start - PURPOSE_CONTEXT), anchor.start)),
      ),
    }));
  return [...named, ...loose];
}
