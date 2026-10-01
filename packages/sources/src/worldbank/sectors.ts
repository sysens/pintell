import type { Sector } from '@pintell/contracts';

import { mapSectors, sectorLabelKey } from '../shared/opportunity.js';

/**
 * The World Bank's sectors onto Pintell's, by name. Two taxonomies are live:
 * FY17 (the v2 projects API, procurement notices and WDS, sometimes with an
 * "FY17 - " prefix) and the current one of the v3 projects API. A
 * "Public Administration - <area>" sector is both public administration and
 * that area. Forestry, water resources and waste are environment as well.
 * Names of the retired "(Historic)" taxonomy map to none.
 */
const SECTOR_NAMES: readonly (readonly [readonly Sector[], readonly string[]])[] = [
  [
    ['agriculture'],
    [
      'Agricultural Extension, Research, and Other Support Activities',
      'Agricultural markets, commercialization and agri-business',
      'Agricultural Markets, Commercialization, Agri-Business and Agriculture finance',
      'Agro-industry',
      'Crops',
      'Fisheries',
      'Irrigation and Drainage',
      'Livestock',
      'Other Agriculture, Fishing and Forestry',
      'Other - Agriculture, Fishing, and Forestry',
    ],
  ],
  [['agriculture', 'environment'], ['Forestry']],
  [
    ['agriculture', 'public_administration'],
    [
      'Public Administration - Agriculture, Fishing & Forestry',
      'Public Administration - Agriculture, Fishing, and Forestry',
    ],
  ],
  [
    ['education'],
    [
      'Adult, Basic and Continuing Education',
      'Early Childhood Education',
      'Lower Secondary General Education',
      'Other Education',
      'Other - Education',
      'Primary Education',
      'Secondary Education',
      'Technical-Vocational Education and Skills Training',
      'Tertiary Education',
      'Upper Secondary General Education',
      'Workforce Development and Vocational Education',
    ],
  ],
  [['education', 'public_administration'], ['Public Administration - Education']],
  [
    ['energy'],
    [
      'Energy Generation - Bioenergy',
      'Energy Generation - Geothermal',
      'Energy Generation - Hydro',
      'Energy Generation - Solar',
      'Energy Generation - Wind',
      'Energy Networks and Storage',
      'Energy Transmission and Distribution',
      'Mining',
      'Non-Renewable Energy Generation',
      'Oil and Gas',
      'Other Energy and Extractives',
      'Other - Energy and Mineral Resources',
      'Power',
      'Renewable energy',
      'Renewable Energy Biomass',
      'Renewable Energy Geothermal',
      'Renewable Energy Hydro',
      'Renewable Energy Solar',
      'Renewable Energy Wind',
    ],
  ],
  [
    ['energy', 'public_administration'],
    ['Public Administration - Energy', 'Public Administration - Energy and Extractives'],
  ],
  [
    ['finance'],
    [
      'Banking Institutions',
      'Capital Markets',
      'Insurance and Pension',
      'Micro- and SME finance',
      'Other Non-bank Financial Institutions',
    ],
  ],
  [['finance', 'public_administration'], ['Public Administration - Financial Sector']],
  [['health'], ['Health', 'Health Facilities and Construction']],
  [['health', 'public_administration'], ['Public Administration - Health']],
  [
    ['industry_trade'],
    [
      'Housing Construction',
      'Manufacturing',
      'Other Industry, Trade and Services',
      'Other - Industry, Trade, and Services',
      'Services',
      'Tourism',
      'Trade',
    ],
  ],
  [
    ['industry_trade', 'public_administration'],
    [
      'Public Administration - Industry, Trade and Services',
      'Public Administration - Industry, Trade, and Services',
    ],
  ],
  [
    ['ict'],
    [
      'Digital Economy - Digital Industry',
      'Digital Infrastructure',
      'ICT Infrastructure',
      'ICT Services',
      'Other Information and Communications Technologies',
    ],
  ],
  [
    ['ict', 'public_administration'],
    [
      'Digital Government - Public Administration',
      'Public Administration - Information and Communications Technologies',
    ],
  ],
  [
    ['public_administration'],
    [
      'Central Government (Central Agencies)',
      'Law and Justice',
      'Other Public Administration',
      'Other - Public Administration',
      'Sub-National Government',
    ],
  ],
  [
    ['social_protection'],
    ['Social Cohesion and Resilience', 'Social Inclusion', 'Social Protection'],
  ],
  [
    ['social_protection', 'public_administration'],
    ['Public Administration - Social Protection', 'Public Administration - Social Risk Management'],
  ],
  [
    ['transport'],
    [
      'Aviation',
      'Other Transportation',
      'Ports/Waterways',
      'Railways',
      'Roads and highways',
      'Rural and Inter-Urban Roads',
      'Urban Transport',
    ],
  ],
  [['transport', 'public_administration'], ['Public Administration - Transportation']],
  [
    ['water_urban'],
    [
      'Other Water Supply, Sanitation and Waste Management',
      'Other - Water, Sanitation, and Solid Waste Management',
      'Sanitation',
      'Sewerage',
      'Water Supply',
    ],
  ],
  [
    ['water_urban', 'environment'],
    ['Waste Management', 'Water Resources'],
  ],
  [
    ['water_urban', 'public_administration'],
    [
      'Public Administration - Water, Sanitation and Waste Management',
      'Public Administration - Water, Sanitation, and Solid Waste Management',
    ],
  ],
];

export const WORLD_BANK_SECTOR_TABLE: ReadonlyMap<string, readonly Sector[]> = new Map(
  SECTOR_NAMES.flatMap(([keys, names]) => names.map((name) => [sectorLabelKey(name), keys])),
);

const FY17_PREFIX = /^FY17\s*-\s*/iu;

/** Pintell sector keys for World Bank sector names, whichever taxonomy printed them. */
export function worldBankSectorKeys(names: readonly string[]): Sector[] {
  return mapSectors(
    names.map((name) => name.replace(FY17_PREFIX, '')),
    WORLD_BANK_SECTOR_TABLE,
  );
}
