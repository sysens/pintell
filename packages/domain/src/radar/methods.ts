/**
 * How the World Bank's procurement method codes (`procurement_method_code`)
 * behave for the radar. The Procurement Regulations (2016 onward) use RFB,
 * RFQ, RFP and the consulting methods; ICB, NCB, SHOP, SSS and DC are the
 * earlier Guidelines' codes, still on older projects' notices.
 */
export type MethodKind =
  /** Open or limited competition among firms on price (goods, works, non-consulting). */
  | 'price_competition'
  /** Competition among consultants on quality and/or cost. */
  | 'consultant_competition'
  /**
   * Consultant's Qualification Selection: the best-qualified firm on the
   * shortlist is the only one asked for a proposal, so one proposal is the method.
   */
  | 'qualification_selection'
  | 'direct'
  /** Direct selection of a UN agency, which the rules allow as such. */
  | 'un_agency'
  | 'individual'
  /** Force account, community-driven, commercial practices, PPP and other arrangements. */
  | 'other'
  | 'unknown';

const KINDS: Readonly<Record<string, MethodKind>> = {
  RFB: 'price_competition',
  RFQ: 'price_competition',
  RFP: 'price_competition',
  ICB: 'price_competition',
  NCB: 'price_competition',
  LIB: 'price_competition',
  SHOP: 'price_competition',
  NS: 'price_competition',
  IS: 'price_competition',
  QCBS: 'consultant_competition',
  QBS: 'consultant_competition',
  FBS: 'consultant_competition',
  LCS: 'consultant_competition',
  SBQ: 'consultant_competition',
  CQS: 'qualification_selection',
  DIR: 'direct',
  CDS: 'direct',
  DC: 'direct',
  SSS: 'direct',
  SSC: 'direct',
  UN: 'un_agency',
  INDV: 'individual',
  IC: 'individual',
  FA: 'other',
  FCA: 'other',
  CDD: 'other',
  CP: 'other',
  CCP: 'other',
  EA: 'other',
  NPO: 'other',
  PPP: 'other',
  APA: 'other',
  PRA: 'other',
  IMP: 'other',
};

export function methodKind(code: string | null | undefined): MethodKind {
  const key = (code ?? '').trim().toUpperCase();
  return key === '' ? 'unknown' : (KINDS[key] ?? 'unknown');
}

/** Methods where several firms were asked to compete, so a lone bidder means something. */
export function isCompetitive(kind: MethodKind): boolean {
  return kind === 'price_competition' || kind === 'consultant_competition';
}

/**
 * Methods won by the lowest evaluated price among responsive bids (Regulations
 * 5.70). Least-Cost Selection is left out: a consultant whose technical score
 * fell short is listed with a price it could never win on.
 */
export function isLowestPriceWins(code: string | null | undefined): boolean {
  const key = (code ?? '').trim().toUpperCase();
  return methodKind(key) === 'price_competition' && key !== 'RFP';
}

/** Methods that skip competition: what a buyer's direct-selection share counts. */
export function isNonCompetitive(kind: MethodKind): boolean {
  return kind === 'direct' || kind === 'un_agency';
}

/**
 * How much less competition a method change means: a re-tender that moves
 * down this order (open bids, then consultant competition, then CQS, then
 * direct) needs a reason the notice should give.
 */
export function competitionRank(kind: MethodKind): number {
  switch (kind) {
    case 'price_competition':
    case 'consultant_competition':
      return 3;
    case 'qualification_selection':
      return 2;
    case 'direct':
    case 'un_agency':
      return 1;
    case 'individual':
    case 'other':
    case 'unknown':
      return 0;
  }
}
