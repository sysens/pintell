import { rule, type SeatRule } from './expert-seat-rule.js';
import { DISCIPLINE_SEAT_RULES } from './expert-seat-rules-discipline.js';
import { SPECIALIST_SEAT_RULES } from './expert-seat-rules-specialist.js';
import { TECHNICAL_SEAT_RULES } from './expert-seat-rules-technical.js';

/**
 * Which seat of the expert directory (`expert_categories.slug`) fills a
 * position a tender names. The directory files every expert under one seat,
 * and the taxonomy of roles has no engineering roles at all, so the seat is
 * how a "Materials Engineer" or a "Resident Engineer" finds candidates.
 *
 * Rules, not a model: the seats are the roles the business recruits for (the
 * fifteen it listed first and the rest of its 86-role key-expert list), a
 * position's title is a few words, and a wrong seat sends a vendor after the
 * wrong people — so a title no rule knows gets no seat rather than a guess.
 * Written against the positions of the sample Requests for Proposals and
 * Terms of Reference (Moldova, Lebanon, Kazakhstan, Kyrgyzstan, Tajikistan,
 * Uzbekistan), Russian titles included, and against the titles the role list
 * names for each role.
 */

/**
 * First match wins, so the narrower seat stands before the broader one. Three
 * bands: seats a title names beside anything else (a panel, a safeguard, a
 * contract or finance specialism, the disciplines a broader rule would
 * swallow), then the team's lead, then the disciplines a team leader may also
 * hold — "Team Leader / Highway Engineer" is the team leader.
 */
const SEAT_RULES: readonly SeatRule[] = [
  ...SPECIALIST_SEAT_RULES,
  ...TECHNICAL_SEAT_RULES,
  ...DISCIPLINE_SEAT_RULES,
];

/**
 * A pool the tender leaves unnamed — "other non-key experts", "short-term
 * experts (as the need may arise)", "Support Staff". It has a budget line and
 * no profession, so there is nobody to look for. Support and administrative
 * staff count only as the whole title: a "Support Staff Coordinator" is a
 * position.
 */
const STAFF_POOL = rule(
  [
    String.raw`^(?:other|various|additional|прочие|другие)\b`,
    String.raw`^short[-\s]term\s+(?:experts?|specialists?|consultants?|staff)\b`,
    String.raw`as\s+(?:the\s+need\s+may\s+arise|needed|required)`,
    String.raw`^(?:\w+\s+(?:and|&)\s+)?(?:support(?:ing)?|administrative|admin|secretarial|clerical)\s+(?:support\s+)?(?:staff|personnel)\s*(?:\([^)]*\))?$`,
    String.raw`^(?:\w+\s+и\s+)?(?:вспомогательн|административн)\w*\s+персонал\w*\s*(?:\([^)]*\))?$`,
    String.raw`^field\s+(?:teams?|assistants|crews?)\b|^(?:field\s+)?technicians\s+(?:to|for)\b`,
  ].join('|'),
);

/** Whether a title names a pool of unnamed staff rather than a position. */
export function isStaffPool(title: string): boolean {
  return STAFF_POOL.test(title.replace(/\s+/gu, ' ').trim());
}

/**
 * A bracket that lists the sections a designer draws ("разделы ТХ Лаборатории,
 * Учебного Центра") names the parts of the design, not the profession: the
 * laboratory there is a building, not where the person works.
 */
const SECTIONS = /\(\s*(?:раздел|sections?\b)[^)]*\)/giu;

/** The seat for a position title, or null when no rule knows it. */
export function seatForPosition(title: string): string | null {
  const name = title.replace(SECTIONS, ' ').replace(/\s+/gu, ' ').trim();
  if (name === '') {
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
  'deputy-team-leader': ['deputy-team-leader'],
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
  'resettlement-land-acquisition-specialist': ['resettlement-specialist'],
  'community-development-stakeholder-engagement-specialist': ['stakeholder-engagement-specialist'],
  'indigenous-peoples-specialist': ['indigenous-peoples-specialist'],
  economist: ['economist'],
  'energy-economist-tariff-specialist': ['tariff-regulatory-economist'],
  'financial-management-specialist': ['financial-management-specialist', 'financial-analyst'],
  'legal-advisor': [
    'legal-counsel-infrastructure',
    'ppp-concession-lawyer',
    'public-procurement-law-expert',
    'regulatory-reform-specialist',
    'land-property-law-expert',
  ],
  'monitoring-evaluation-specialist': ['monitoring-evaluation-specialist'],
  'institutional-development-specialist': ['institutional-development-specialist'],
  'capacity-building-training-specialist': ['training-capacity-building-specialist'],
};

/** The taxonomy roles that fill `seat` besides the seat's own experts. */
export function rolesForSeat(seat: string): readonly string[] {
  return SEAT_ROLES[seat] ?? [];
}

/**
 * Seats whose experts are candidates for another seat's positions as well: a
 * social development position is filled from the environmental and social
 * experts too, a bridge engineer's from the structural engineers, and all of
 * them are ranked by their own titles like everyone else. One way unless both
 * are listed — a resettlement specialist is not a gender specialist's seat.
 */
export const RELATED_SEATS: Readonly<Record<string, readonly string[]>> = {
  'gender-social-development-specialist': ['environmental-social-expert'],
  'resettlement-land-acquisition-specialist': [
    'environmental-social-expert',
    'gender-social-development-specialist',
  ],
  'community-development-stakeholder-engagement-specialist': [
    'gender-social-development-specialist',
    'environmental-social-expert',
  ],
  'indigenous-peoples-specialist': ['gender-social-development-specialist'],
  'gbv-sea-sh-specialist': ['gender-social-development-specialist'],
  'independent-es-panel-expert': ['environmental-social-expert'],
  'disaster-risk-reduction-specialist': ['climate-resilience-specialist'],
  'deputy-team-leader': ['team-leader-project-manager'],
  'team-leader-project-manager': ['deputy-team-leader'],
  'highway-pavement-engineer': ['resident-engineer-structural-engineer'],
  'bridge-engineer': ['resident-engineer-structural-engineer'],
  'resident-engineer-structural-engineer': ['highway-pavement-engineer', 'bridge-engineer'],
  'materials-laboratory-engineer': ['qa-qc-expert'],
  'qa-qc-expert': ['materials-laboratory-engineer'],
  'engineering-geologist': ['geotechnical-engineer'],
  'geotechnical-engineer': ['engineering-geologist'],
  'landscape-architect': ['architect-design-architect'],
  'fidic-adjudicator-dab-member': ['procurement-contract-specialist-fidic'],
  'energy-economist-tariff-specialist': ['economist'],
  'public-financial-management-specialist': ['financial-management-specialist'],
  'dam-safety-panel-expert': ['dam-engineer'],
  'dam-engineer': ['hydraulic-water-resources-engineer'],
  hydrologist: ['hydraulic-water-resources-engineer'],
  'hydraulic-water-resources-engineer': ['hydrologist', 'irrigation-drainage-engineer'],
  'irrigation-drainage-engineer': ['hydraulic-water-resources-engineer'],
  'water-supply-engineer': ['wastewater-sewerage-engineer'],
  'wastewater-sewerage-engineer': ['water-supply-engineer'],
  'transmission-distribution-engineer': ['power-systems-engineer'],
  'power-systems-engineer': ['transmission-distribution-engineer'],
};

/** Every seat a position of `seat` is filled from: its own first, then the related ones. */
export function seatsFilling(seat: string): readonly string[] {
  return [seat, ...(RELATED_SEATS[seat] ?? [])];
}
