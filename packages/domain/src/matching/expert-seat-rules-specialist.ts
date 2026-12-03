import { rule, type SeatRule } from './expert-seat-rule.js';

/**
 * Seats a title names beside anything else: a panel, a safeguard, a finance,
 * legal or contract specialism. They stand first, so "Team Leader /
 * Environmental Specialist" is the environmental seat's.
 */
export const SPECIALIST_SEAT_RULES: readonly SeatRule[] = [
  [
    'fidic-adjudicator-dab-member',
    rule(String.raw`adjudicat|dispute\s+(?:adjudication\s+)?board|\bdaa?b\b`),
  ],
  ['dam-safety-panel-expert', rule(String.raw`dam\s+safety|\bicold\b|безопасност\w+\s+плотин`)],
  [
    'independent-es-panel-expert',
    rule(
      String.raw`(?:independent|e&s|environmental\s+and\s+social)\s+panel|independent\s+(?:environmental|monitoring)|panel\s+of\s+experts`,
    ),
  ],
  ['fire-life-safety-engineer', rule(String.raw`\bfire\b|life\s+safety|пожарн`)],
  // A road safety auditor is not an occupational safety officer.
  [
    'road-safety-specialist',
    rule(String.raw`road\s+safety|traffic\s+safety|безопасност\w+\s+(?:дорожн|движени)`),
  ],
  ['edge-expert-green-building', rule(String.raw`\bedge\b|green\s+building|\bleed\b|\bbreeam\b`)],
  [
    'gbv-sea-sh-specialist',
    rule(String.raw`\bgbv\b|gender[-\s]based\s+violence|\bsea\s*/?-?\s*sh\b|sexual\s+exploitation`),
  ],
  [
    'disaster-risk-reduction-specialist',
    rule(
      String.raw`disaster|\bdrr\b|\bdrm\b|emergency\s+(?:management|preparedness|response)|чрезвычайн\w+\s+ситуаци|стихийн\w+\s+бедстви`,
    ),
  ],
  ['climate-resilience-specialist', rule(String.raw`climate|resilien|климат`)],
  [
    'indigenous-peoples-specialist',
    rule(String.raw`indigenous|ethnic\s+minorit|коренн\w+\s+народ`),
  ],
  [
    'resettlement-land-acquisition-specialist',
    rule(
      String.raw`resettlement|land\s+acquisition|\blarp\b|\brap\s+specialist|livelihood\s+restoration|переселени|изъяти\w+\s+земел`,
    ),
  ],
  [
    'gender-social-development-specialist',
    rule(String.raw`gender|\bgesi\b|social\s+development|гендер|социальн\w+\s+развити`),
  ],
  [
    'community-development-stakeholder-engagement-specialist',
    rule(
      String.raw`community\s+(?:development|mobili[sz]ation|engagement|liaison)|stakeholder\s+engagement|public\s+(?:consultation|participation|outreach)|\bngo\b|взаимодействи\w+\s+с\s+заинтересованн|общественн\w+\s+(?:консультаци|слушани)`,
    ),
  ],
  [
    'hse-specialist',
    rule(
      String.raw`\bhse\b|\bohs\b|\behs\b|health\s*(?:and|&|,)\s*safety|occupational|\bsafety\b|охран\w+\s+труда|техник\w+\s+безопасност`,
    ),
  ],
  ['gis-specialist', rule(String.raw`\bgis\b|geospatial|geo-?information|\bгис\b|геоинформаци`)],
  [
    'remote-sensing-specialist',
    rule(
      String.raw`remote\s+sensing|earth\s+observation|satellite\s+imag|image\s+analyst|дистанционн\w+\s+зондировани`,
    ),
  ],
  [
    'environmental-social-expert',
    rule(
      String.raw`environment|ecolog|\bsocial\b|safeguard|\besia\b|biodiversity|air\s+quality|botan|entomolog|zoolog|ornitholog|ichthyolog|\bedna\b|эколог|социальн|ботаник|энтомолог|зоолог|орнитолог|ихтиолог`,
    ),
  ],
  [
    'energy-economist-tariff-specialist',
    rule(
      String.raw`energy\s+economist|power\s+sector\s+economist|regulatory\s+economist|tariff|тариф`,
    ),
  ],
  [
    'public-financial-management-specialist',
    rule(
      String.raw`public\s+financ|\bpfm\b|\bpefa\b|budget\s+reform|государственн\w+\s+финанс|бюджетн\w+\s+реформ`,
    ),
  ],
  [
    'ppp-transaction-advisory-specialist',
    rule(
      String.raw`\bppp\b|public[-\s]private\s+partnership|transaction\s+advis|project\s+finance\b|\bгчп\b|государственно-частн`,
    ),
  ],
  [
    'banking-expert',
    rule(
      String.raw`\bbanking\b|financial\s+sector|sme\s+finance|credit\s+line|microfinance|банковск`,
    ),
  ],
  [
    'financial-management-specialist',
    rule(
      String.raw`financial\s+(?:management|specialist|analyst|expert|controller|manager|modell?\w*)|\bfm\s+specialist|finance\s+(?:specialist|expert|manager|officer)|accountant|accounting\s+(?:specialist|expert|officer)|бухгалтер|финансов\w+\s+(?:менеджмент|управлени|специалист|аналитик)|специалист\s+по\s+финанс`,
    ),
  ],
  [
    'economist',
    rule(
      String.raw`economist|economic\s+(?:analysis|analyst|expert|specialist)|\bin\s+economics\b|экономист`,
    ),
  ],
  [
    'legal-advisor',
    rule(
      String.raw`\blegal\b|lawyer|\blaw\b|\bcounsel\b|jurist|юрист|юридическ|правов\w+\s+(?:эксперт|специалист|консультант)`,
    ),
  ],
  [
    'procurement-contract-specialist-fidic',
    rule(String.raw`procurement|\bcontracts?\b|\bfidic\b|claims|закупк|контракт`),
  ],
  [
    'quantity-surveyor-cost-engineer',
    rule(String.raw`quantity\s+survey|(?<!replacement\s+)\bcost\b|estimator|сметчик|смет\w*\b`),
  ],
];
