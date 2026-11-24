import type { NoticeSource } from '@pintell/contracts';

/**
 * Who may bid under each bank's rules, for the eligibility gate (M3 §1:
 * "ADB'da ro'yxatdan o'tish uchun firma ADB a'zosi mamlakatda tashkil etilgan
 * bo'lishi kerak").
 *
 * Curated, deliberately short of complete: a country named here is a member
 * beyond doubt, and the gate passes; a country missing from a list leaves the
 * gate `unknown` for the firm to check, never `failed` — a false pass on a gate
 * is the costly error (M3 §6), and a wrong exclusion would be the other one.
 * Members whose access a bank has suspended (Russia and Belarus at the EBRD
 * and the AIIB since 2022) are left out on purpose.
 *
 * Review when a bank admits members; the date of the last review is below.
 */
export const MEMBERS_REVIEWED_ON = '2026-10-06';

const ADB_REGIONAL =
  'AF AM AU AZ BD BT BN KH CN CK FJ GE HK IN ID JP KZ KI KR KG LA MY MV MH FM MN MM NR NP NZ NU PK PW PG PH WS SG SB LK TW TJ TH TL TO TM TV UZ VU VN';
const ADB_NON_REGIONAL = 'AT BE CA DK FI FR DE IE IL IT LU NL NO PT ES SE CH TR GB US';
const AIIB =
  'AF AM AU AT AZ BD BE BN KH CA CN CY DK EG FI FR GE DE GR HK HU IS IN ID IR IE IL IT JO KZ KR KG LA LU MY MV MT MN MM NP NL NZ NO OM PK PH PL PT QA SA SG ES LK SE CH TJ TH TL TR AE GB UZ VN';
const EBRD =
  'AL AM AU AT AZ BE BA BG CA CN HR CY CZ DK EG EE FI FR GE DE GR HU IS IN IE IL IT JP JO KZ KR XK KG LV LB LI LT LU MT MX MD MN ME MA NL NZ MK NO PL PT RO RS SK SI ES SE CH TJ TN TR TM UA AE GB US UZ';

const set = (codes: string): ReadonlySet<string> => new Set(codes.split(' '));

/**
 * The World Bank opens its procurement to firms of every country, save where
 * UN Security Council sanctions bar them; those are held for the firm to
 * check rather than decided here.
 */
export const WORLD_BANK_HELD: ReadonlySet<string> = set('KP IR');

export type MembershipRule =
  | { readonly kind: 'members'; readonly members: ReadonlySet<string> }
  | { readonly kind: 'open'; readonly held: ReadonlySet<string> }
  | { readonly kind: 'unknown' };

export const BANK_ELIGIBILITY: Readonly<Record<NoticeSource, MembershipRule>> = {
  adb: { kind: 'members', members: set(`${ADB_REGIONAL} ${ADB_NON_REGIONAL}`) },
  aiib: { kind: 'members', members: set(AIIB) },
  ebrd: { kind: 'members', members: set(EBRD) },
  worldbank: { kind: 'open', held: WORLD_BANK_HELD },
  // Mirror-only funders: their eligibility rules are not curated here yet, so the
  // gate stays `unknown` for the firm to check — never a false pass (see above).
  ungm: { kind: 'unknown' },
  isdb: { kind: 'unknown' },
  afdb: { kind: 'unknown' },
  ec: { kind: 'unknown' },
  ted: { kind: 'unknown' },
  iadb: { kind: 'unknown' },
  grantsgov: { kind: 'unknown' },
  other: { kind: 'unknown' },
};

/** The registration a bank's e-procurement system needs before an EOI (M3 §1). */
export const BANK_REGISTRATION: Readonly<Partial<Record<NoticeSource, string>>> = {
  adb: 'ADB_CMS',
  ebrd: 'EBRD_ECEPP',
};
