import type { TenderCategory } from '@pintell/contracts';

import { compileKeywords, type CompiledKeyword } from './keywords.js';

/** The five directions the keyword table can vote for. `other`/`unknown` are outcomes, not buckets. */
export type ScoredCategory = Exclude<TenderCategory, 'other' | 'unknown'>;

/**
 * Weighted keywords per direction. Longer, more specific phrases score higher so
 * "supply and installation of a water treatment plant" lands on supply rather
 * than construction. Order matters only for ties: the earlier direction wins.
 *
 * Additions over the legacy table come from the agent review of 2,063 award
 * notices (legacy D40): 400 of them ended as `it` because the table knew
 * `computer` but not laptops, servers or licences, and about 180 rural road
 * asphalting contracts sat in `services` and `supply` because nothing here said
 * asphalt was works.
 */
const RAW_CATEGORY_KEYWORDS: readonly (readonly [
  ScoredCategory,
  readonly (readonly [string, number])[],
])[] = [
  [
    'construction',
    [
      ['construction of', 6],
      ['civil works', 6],
      ['rehabilitation of', 5],
      ['reconstruction', 5],
      ['road works', 5],
      ['earthworks', 4],
      ['building', 3],
      ['bridge', 3],
      ['pipeline', 3],
      ['drilling', 3],
      ['installation works', 4],
      ['repair works', 4],
      ['infrastructure', 2],
      ['works contract', 5],
      ['turnkey', 3],
      ['irrigation', 2],
      ['asphalt', 4],
    ],
  ],
  [
    'consulting',
    [
      ['consultancy', 6],
      ['consulting serv', 6],
      ['consultant', 5],
      ['recruitment of', 5],
      ['individual consultant', 6],
      ['advisory', 4],
      ['feasibility study', 5],
      ['technical assistance', 5],
      ['audit', 4],
      ['design services', 4],
      ['supervision services', 5],
      ['training', 3],
      ['study', 2],
      ['assessment', 3],
      ['expression of interest', 2],
      ['capacity building', 3],
      ['survey', 2],
      ['evaluation', 2],
    ],
  ],
  [
    'supply',
    [
      ['procurement of', 5],
      ['supply of', 6],
      ['supply and delivery', 6],
      ['purchase of', 5],
      ['goods', 3],
      ['equipment', 4],
      ['furniture', 4],
      ['vehicles', 4],
      ['medical equipment', 5],
      ['laboratory equipment', 5],
      ['spare parts', 4],
      ['materials', 3],
      ['machinery', 4],
      ['delivery of', 3],
    ],
  ],
  [
    'it',
    [
      ['software', 5],
      ['information technology', 5],
      ['it equipment', 5],
      ['computer', 4],
      ['hardware', 3],
      ['network', 3],
      ['data center', 5],
      ['data centre', 5],
      ['digital', 3],
      ['erp', 4],
      ['management information system', 5],
      ['web portal', 4],
      ['cyber', 3],
      ['telecommunication', 4],
      ['laptop', 4],
      ['server', 3],
      ['licence', 3],
      ['license', 3],
    ],
  ],
  [
    'services',
    [
      // Normalised to "non consulting" at compile time; the legacy entry kept the
      // hyphen that normalisation removes from the text, so it never matched.
      ['non-consulting', 6],
      ['catering', 4],
      ['cleaning', 4],
      ['security services', 5],
      ['logistics', 3],
      ['transportation serv', 4],
      ['maintenance serv', 4],
      ['insurance', 4],
      ['printing', 3],
      ['hotel', 3],
      ['event', 2],
    ],
  ],
];

export const CATEGORY_KEYWORDS: ReadonlyMap<ScoredCategory, readonly CompiledKeyword[]> = new Map(
  RAW_CATEGORY_KEYWORDS.map(([category, entries]) => [category, compileKeywords(entries)]),
);

/**
 * Procurement method codes carry strong signal on their own: the World Bank
 * groups consultant selection methods apart from goods and works.
 */
export const METHOD_HINTS: Readonly<Record<string, ScoredCategory>> = {
  QCBS: 'consulting',
  QBS: 'consulting',
  CQS: 'consulting',
  LCS: 'consulting',
  FBS: 'consulting',
  INDV: 'consulting',
  SSS: 'consulting',
};
export const METHOD_HINT_BONUS = 8;

/**
 * Methods that never select a consultant. The agent review (legacy D40) read
 * 400 consecutive `ICB` award notices and found a quarter of them filed as
 * `consulting`; nothing in the table said International Competitive Bidding is
 * for goods and works. These codes veto a `consulting` verdict: the keyword
 * runner-up wins instead, or the notice stays `unknown` for escalation.
 */
export const NON_CONSULTING_METHODS: ReadonlySet<string> = new Set(['ICB', 'NCB', 'RFB', 'RFQ']);

/**
 * Procurement group codes: CS = consulting services, GO = goods, CW = works,
 * NC = non-consulting services. NEEDS_VERIFICATION (legacy Q19): the expansions
 * are read off the code names, not out of the Procurement Regulations.
 */
export const GROUP_HINTS: Readonly<Record<string, ScoredCategory>> = {
  CS: 'consulting',
  GO: 'supply',
  CW: 'construction',
  NC: 'services',
};
export const GROUP_HINT_BONUS = 6;

/**
 * The three codes the keyword table may not overrule. Measured over the 20,795
 * mirrored notices carrying both (legacy D38), the code and the keywords agree
 * on 97.7% of CS, 95.7% of GO and 95.9% of CW, so where they disagree the
 * keyword guess is what is usually wrong. `NC` is absent on purpose: it agrees
 * on 49% (685 of 1,386), worse than a coin flip, so `NC -> services` is more
 * likely a wrong mapping than a reliable code and stays a +6 hint.
 */
export const GROUP_DECIDES: Readonly<Record<string, ScoredCategory>> = {
  CS: 'consulting',
  GO: 'supply',
  CW: 'construction',
};

/** Only the first 4,000 normalised characters of the body are read. */
export const BODY_CHAR_LIMIT = 4000;

/** Winning score at which the direction's confidence stops being damped. */
export const CATEGORY_CONFIDENCE_SATURATION = 18;
