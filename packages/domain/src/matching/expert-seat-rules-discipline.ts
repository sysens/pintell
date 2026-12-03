import { NOT_RESIDENT, rule, type SeatRule } from './expert-seat-rule.js';

/**
 * The team's lead, then the disciplines a team leader may also hold: "Team
 * Leader / Highway Engineer" is the team leader. The broadest rule, the
 * resident and structural engineer's, is last.
 */
export const DISCIPLINE_SEAT_RULES: readonly SeatRule[] = [
  [
    'deputy-team-leader',
    rule(
      String.raw`(?:deputy|alternate|co-?)\s*(?:team\s+leader|chief\s+of\s+party)|deputy\s+project\s+(?:manager|director)|\bdtl\b|заместител\w+\s+(?:руководител\w+\s+(?:группы|проекта)|директор\w*\s+проект)`,
    ),
  ],
  [
    'team-leader-project-manager',
    rule(
      String.raw`team\s+lead(?:er)?\b|chief\s+of\s+party|project\s+(?:manager|director)|chief\s+project\s+engineer|руководител\w+\s+(?:группы|проекта)|главн\w+\s+инженер\w*\s+проекта|\bгип\b|директор\w*\s+(?:проект|(?:проектн\w+\s+)?организаци\w*\s+по\s+проектировани)`,
    ),
  ],
  [
    'monitoring-evaluation-specialist',
    rule(
      String.raw`monitoring\s+(?:and|&)\s+evaluation|\bm&e\b|\bmel\b|\bmeal\b|monitoring\s+specialist|evaluation\s+(?:specialist|expert)|results\s+framework|мониторинг\w*\s+и\s+оценк`,
    ),
  ],
  [
    'institutional-development-specialist',
    rule(
      String.raw`institutional|governance\s+(?:specialist|expert|adviser|advisor)|институциональн`,
    ),
  ],
  [
    'capacity-building-training-specialist',
    rule(
      String.raw`capacity\s+(?:building|development)|training\s+(?:specialist|expert|coordinator|manager|of\s+trainers)|\btrainer\b|повышени\w+\s+потенциал|специалист\s+по\s+обучени`,
    ),
  ],
  [
    'change-management-specialist',
    rule(
      String.raw`change\s+manage|organi[sz]ational\s+(?:change|development)|управлени\w+\s+изменени`,
    ),
  ],
  [
    'communication-specialist',
    rule(
      String.raw`\bcommunications?\s+(?:specialist|expert|officer|strategy|consultant|manager|advis\w+)|stakeholder\s+communication|public\s+relations|специалист\s+по\s+(?:коммуникаци|связям\s+с\s+общественност)`,
    ),
  ],
  [
    'valuation-compensation-specialist',
    rule(
      String.raw`valuation|\bvaluer\b|compensation\s+specialist|appraiser|replacement\s+cost|оценщик|оценк\w+\s+(?:имуществ|земл|стоимост)`,
    ),
  ],
  // After the quantity surveyor: a land surveyor measures ground, not quantities.
  [
    'land-surveyor',
    rule(
      String.raw`land\s+survey|\bsurveyors?\b|survey\s+engineer|topograph|cadastr|geodes|геодез|топограф|кадастр|землеустро`,
    ),
  ],
  [
    'solid-waste-management-engineer',
    rule(
      String.raw`solid\s+waste|waste\s+management|landfill|тверд\w+\s+(?:бытов\w+\s+)?отход|\bтбо\b|\bтко\b`,
    ),
  ],
  [
    'non-revenue-water-specialist',
    rule(String.raw`non[-\s]revenue\s+water|\bnrw\b|leakage|water\s+loss|потер\w+\s+воды`),
  ],
  ['dam-engineer', rule(String.raw`\bdams?\b|плотин|дамб`)],
  [
    'river-flood-management-engineer',
    rule(
      String.raw`flood|river\s+(?:engineer\w*|training|basin|management)|паводк|наводнени|берегоукреп|русл\w+\s+работ`,
    ),
  ],
  [
    'irrigation-drainage-engineer',
    rule(
      String.raw`irrigat|on-farm|(?<!roads?\s+(?:and|&)\s+)drainage\s+(?:engineer|specialist|expert)|melioration|ирригаци|мелиора`,
    ),
  ],
  // At a word's start further down: a hydrogeologist studies water, not foundations.
  ['hydrogeologist', rule(String.raw`hydrogeolog|groundwater|гидрогеолог|подземн\w+\s+вод`)],
  ['hydrologist', rule(String.raw`hydrolog|гидролог`)],
  [
    'water-supply-engineer',
    rule(
      String.raw`water\s+supply|\bwater\s+treatment|water\s+distribution|drinking\s+water|\bwss\b|\bwash\b|water\s+(?:and|&)\s+sanitation|водоснабжен|водоподготовк|\bн?вк\b`,
    ),
  ],
  [
    'wastewater-sewerage-engineer',
    rule(String.raw`waste\s*water|sewer|sanitation|канализаци|сточн\w+\s+вод|водоотведени`),
  ],
  [
    'hydraulic-water-resources-engineer',
    rule(
      String.raw`hydraulic|water\s+resources?|water\s+management|\biwrm\b|гидравл|гидротехн|водн\w+\s+(?:ресурс|хозяйств)`,
    ),
  ],
  ['coastal-engineer', rule(String.raw`coastal|shoreline|берегов\w+\s+(?:защит|инженер)`)],
  [
    'port-maritime-engineer',
    rule(String.raw`\bports?\b|maritime|harbou?r|\bmarine\b|портов|морск`),
  ],
  ['tunnel-engineer', rule(String.raw`tunnel|underground\s+construction|\bnatm\b|тоннел|туннел`)],
  ['railway-engineer', rule(String.raw`railway|\brail\b|\btrack\s+engineer|железнодорожн|\bжд\b`)],
  [
    'materials-laboratory-engineer',
    rule(
      String.raw`\bmaterials?\s+(?:engineer|testing|specialist|expert)|laborator|\blab\s+(?:manager|technician|engineer)|лаборатор|материаловед`,
    ),
  ],
  ['seismic-engineering-specialist', rule(String.raw`seismic|earthquake|сейсм`)],
  // At a word's start: a hydrogeologist was seated above.
  ['engineering-geologist', rule(String.raw`\bgeolog|geophysic|\bгеолог|геофизи`)],
  [
    'municipal-engineer',
    rule(
      String.raw`municipal|urban\s+(?:infrastructure|development|services)|коммунальн|муниципальн`,
    ),
  ],
  [
    'rural-infrastructure-engineer',
    rule(String.raw`rural\s+(?:infrastructure|roads?|development)|сельск\w+\s+инфраструктур`),
  ],
  [
    'agricultural-engineer',
    rule(
      String.raw`agricultur\w+\s+(?:engineer\w*|infrastructure|mechani[sz]ation)|agro\W?engineer|агроинженер|инженер\w*\s+сельск\w+\s+хозяйств`,
    ),
  ],
  [
    'highway-pavement-engineer',
    rule(
      String.raw`${NOT_RESIDENT}.*(?:highway|pavement|\broads?\s+(?:engineer|design\w*|specialist|expert)|автодорог|дорожн\w+\s+(?:инженер|одежд)|инженер\W+дорожник)`,
    ),
  ],
  // The engineer who designs bridges; an inspector on site supervises works.
  [
    'bridge-engineer',
    rule(String.raw`${NOT_RESIDENT}.*(?:\bbridges?\b(?!\s+inspector)|мостов|инженер\W+мостовик)`),
  ],
  [
    'resident-engineer-structural-engineer',
    rule(
      String.raw`resident\s+engineer|engineer['’]?s\s+representative|\bstructur|civil\s+engineer|infrastructure\s+engineer|bridge|highway|road\s+(?:engineer|design|inspector)|site\s+(?:engineer|supervisor|inspector)|pavement|chief\s+engineer|конструктор|инженер\W+строител|главн\w+\s+инженер|технадзор`,
    ),
  ],
];
