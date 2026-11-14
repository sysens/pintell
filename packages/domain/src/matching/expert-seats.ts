/**
 * Which seat of the expert directory (`expert_categories.slug`) fills a
 * position a tender names. The directory files every expert under one seat,
 * and the taxonomy of roles has no engineering roles at all, so the seat is
 * how a "Materials Engineer" or a "Resident Engineer" finds candidates.
 *
 * Rules, not a model: the seats are fifteen and fixed by the business, a
 * position's title is a few words, and a wrong seat sends a vendor after the
 * wrong people — so a title no rule knows gets no seat rather than a guess.
 * Written against the positions of the sample Requests for Proposals and
 * Terms of Reference (Moldova, Lebanon, Kazakhstan, Kyrgyzstan, Tajikistan,
 * Uzbekistan), Russian titles included.
 */

const WORD = String.raw`[\p{L}\p{N}_]`;
const BOUNDARY = `(?:(?<=${WORD})(?!${WORD})|(?<!${WORD})(?=${WORD}))`;

/**
 * A pattern whose `\b` and `\w` know Cyrillic: in a JavaScript regular
 * expression both are ASCII-only even with the `u` flag, and the Russian half
 * of every rule would silently match nothing.
 */
const rule = (source: string): RegExp =>
  new RegExp(
    source
      .replaceAll(String.raw`\b`, BOUNDARY)
      .replaceAll(String.raw`\W`, `(?!${WORD}).`)
      .replaceAll(String.raw`\w`, WORD),
    'iu',
  );

/**
 * A title that looks like a seat's but is another profession: a road safety
 * auditor is not an occupational safety officer, and a land surveyor measures
 * ground, not quantities.
 */
const NO_SEAT = rule(
  String.raw`road\s+safety|traffic\s+safety|land\s+survey|безопасност\w+\s+(?:дорожн|движени)`,
);

/** First match wins, so the narrower seat stands before the broader one. */
const SEAT_RULES: readonly (readonly [slug: string, pattern: RegExp])[] = [
  ['fire-life-safety-engineer', rule(String.raw`\bfire\b|life\s+safety|пожарн`)],
  ['edge-expert-green-building', rule(String.raw`\bedge\b|green\s+building|\bleed\b|\bbreeam\b`)],
  ['climate-resilience-specialist', rule(String.raw`climate|resilien|климат`)],
  [
    'gender-social-development-specialist',
    rule(String.raw`gender|social\s+development|гендер|социальн\w+\s+развити`),
  ],
  [
    'hse-specialist',
    rule(
      String.raw`\bhse\b|\bohs\b|\behs\b|health\s*(?:and|&|,)\s*safety|occupational|\bsafety\b|охран\w+\s+труда|техник\w+\s+безопасност`,
    ),
  ],
  [
    'environmental-social-expert',
    rule(
      String.raw`environment|ecolog|\bsocial\b|safeguard|resettlement|\besia\b|biodiversity|air\s+quality|эколог|социальн|переселени`,
    ),
  ],
  [
    'procurement-contract-specialist-fidic',
    rule(String.raw`procurement|contract|\bfidic\b|claims|закупк|контракт`),
  ],
  [
    'quantity-surveyor-cost-engineer',
    rule(String.raw`quantity\s+survey|\bcost\b|estimator|сметчик|смет\w*\b`),
  ],
  [
    // A project planner, not a spatial or urban one.
    'planning-scheduling-engineer',
    rule(
      String.raw`\bplanner\b|schedul|project\s+planning|planning\s+(?:and\s+scheduling|engineer|manager)|инженер\W+планировщик`,
    ),
  ],
  [
    'qa-qc-expert',
    rule(
      String.raw`\bqa\b|\bqc\b|quality\s+(?:assurance|control|management|manager|engineer|and\s+material)|materials?\s+engineer|laborator|контрол\w+\s+качеств|лаборатор|материаловед`,
    ),
  ],
  // At a word's start: a hydrogeologist studies water, not foundations.
  ['geotechnical-engineer', rule(String.raw`\bgeotechn|\bgeolog|\bгеотехн|\bгеолог`)],
  [
    'mep-engineer',
    rule(
      String.raw`\bmep\b|mechanical|electrical|\bhvac\b|plumbing|heating|ventilation|sewerage|электр|механик|отоплен|вентиляц|водоснабжен|канализаци`,
    ),
  ],
  ['architect-design-architect', rule(String.raw`architect|архитект`)],
  [
    'team-leader-project-manager',
    rule(
      String.raw`team\s+leader|project\s+(?:manager|director)|chief\s+project\s+engineer|руководител\w+\s+(?:группы|проекта)|главн\w+\s+инженер\w*\s+проекта|\bгип\b`,
    ),
  ],
  [
    'resident-engineer-structural-engineer',
    rule(
      String.raw`resident\s+engineer|structur|civil\s+engineer|bridge|highway|road\s+(?:engineer|design|inspector)|site\s+(?:engineer|supervisor|inspector)|pavement|chief\s+engineer|конструктор|инженер\W+строител|главн\w+\s+инженер|технадзор`,
    ),
  ],
];

/**
 * A pool the tender leaves unnamed — "other non-key experts", "short-term
 * experts (as the need may arise)". It has a budget line and no profession,
 * so there is nobody to look for.
 */
const STAFF_POOL = rule(
  String.raw`^(?:other|various|additional|прочие|другие)\b|^short[-\s]term\s+(?:experts?|specialists?|consultants?|staff)\b|as\s+(?:the\s+need\s+may\s+arise|needed|required)`,
);

/** Whether a title names a pool of unnamed staff rather than a position. */
export function isStaffPool(title: string): boolean {
  return STAFF_POOL.test(title.replace(/\s+/gu, ' ').trim());
}

/** The seat for a position title, or null when no rule knows it. */
export function seatForPosition(title: string): string | null {
  const name = title.replace(/\s+/gu, ' ').trim();
  if (name === '' || NO_SEAT.test(name)) {
    return null;
  }
  return SEAT_RULES.find(([, pattern]) => pattern.test(name))?.[0] ?? null;
}

/** Every seat the rules can name: a seat missing from the directory is a rule nobody can use. */
export const RULED_SEATS: readonly string[] = SEAT_RULES.map(([slug]) => slug);

/**
 * The taxonomy roles (`expert_types.slug`) that fill a seat as well. An expert
 * holds one seat but may work in several roles — a team leader who is also a
 * contract specialist sits under the first and is found for the second by
 * the role — so a seat's candidates are its own experts and the experts of
 * these roles. A seat without an entry is filled from the seat alone: the
 * taxonomy has no engineering roles.
 */
export const SEAT_ROLES: Readonly<Record<string, readonly string[]>> = {
  'team-leader-project-manager': ['team-leader', 'deputy-team-leader', 'project-manager'],
  'quantity-surveyor-cost-engineer': ['quantity-surveyor'],
  'hse-specialist': ['ohs-hse-specialist'],
  'procurement-contract-specialist-fidic': [
    'procurement-specialist',
    'contract-management-specialist',
    'fidic-claims-specialist',
  ],
  'environmental-social-expert': [
    'es-safeguards-specialist',
    'esia-specialist',
    'esmp-specialist',
    'resettlement-specialist',
    'social-development-specialist',
    'stakeholder-engagement-specialist',
    'biodiversity-specialist',
  ],
  'gender-social-development-specialist': ['gender-specialist', 'social-development-specialist'],
  'climate-resilience-specialist': ['climate-change-specialist'],
};

/** The taxonomy roles that fill `seat` besides the seat's own experts. */
export function rolesForSeat(seat: string): readonly string[] {
  return SEAT_ROLES[seat] ?? [];
}

/**
 * Seats whose experts are candidates for another seat's positions as well: a
 * social development position is filled from the environmental and social
 * experts too, who are ranked by their own titles like everyone else. One
 * way only — a resettlement specialist is not a gender specialist's seat.
 */
export const RELATED_SEATS: Readonly<Record<string, readonly string[]>> = {
  'gender-social-development-specialist': ['environmental-social-expert'],
};

/** Every seat a position of `seat` is filled from: its own first, then the related ones. */
export function seatsFilling(seat: string): readonly string[] {
  return [seat, ...(RELATED_SEATS[seat] ?? [])];
}
