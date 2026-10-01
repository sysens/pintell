import { describe, expect, it } from 'vitest';

import { worldBankSectorKeys } from './sectors.js';

/** Every sector name on the World Bank projects mirrored locally on 2026-09-25 (FY17 taxonomy). */
const MIRRORED = [
  'Central Government (Central Agencies)',
  'Social Protection',
  'Sub-National Government',
  'Public Administration - Agriculture, Fishing & Forestry',
  'Irrigation and Drainage',
  'Other Public Administration',
  'Public Administration - Energy and Extractives',
  'Agricultural markets, commercialization and agri-business',
  'ICT Services',
  'Public Administration - Education',
  'Water Supply',
  'Public Administration - Water, Sanitation and Waste Management',
  'Public Administration - Social Protection',
  'Agricultural Extension, Research, and Other Support Activities',
  'Other Industry, Trade and Services',
  'Health',
  'Rural and Inter-Urban Roads',
  'Energy Transmission and Distribution',
  'Banking Institutions',
  'Other Agriculture, Fishing and Forestry',
  'Other Energy and Extractives',
  'Tertiary Education',
  'Public Administration - Health',
  'Sanitation',
  'Other Water Supply, Sanitation and Waste Management',
  'Other Non-bank Financial Institutions',
  'ICT Infrastructure',
  'Crops',
  'Secondary Education',
  'Public Administration - Industry, Trade and Services',
  'Livestock',
  'Public Administration - Transportation',
  'Primary Education',
  'Workforce Development and Vocational Education',
  'Other Education',
  'Early Childhood Education',
  'Public Administration - Financial Sector',
  'Public Administration - Information and Communications Technologies',
  'Mining',
  'Law and Justice',
  'Waste Management',
  'Fisheries',
  'Forestry',
  'Renewable Energy Hydro',
  'Other Information and Communications Technologies',
  'Renewable Energy Solar',
  'Renewable Energy Biomass',
  'Tourism',
  'Oil and Gas',
  'Health Facilities and Construction',
  'Trade',
  'Other Transportation',
  'Renewable Energy Geothermal',
  'Services',
  'Renewable Energy Wind',
  'Insurance and Pension',
  'Housing Construction',
  'Railways',
  'Capital Markets',
  'Adult, Basic and Continuing Education',
  'Urban Transport',
  'Non-Renewable Energy Generation',
  'Manufacturing',
  'Power',
  'Aviation',
];

describe('worldBankSectorKeys', () => {
  it('maps every sector name the mirrored projects carry', () => {
    const unmapped = MIRRORED.filter((name) => worldBankSectorKeys([name]).length === 0);
    expect(unmapped).toEqual([]);
  });

  it('reads the current taxonomy and the FY17 prefix alike', () => {
    expect(worldBankSectorKeys(['Energy Generation - Solar', 'Digital Infrastructure'])).toEqual([
      'energy',
      'ict',
    ]);
    expect(worldBankSectorKeys(['FY17 - Water Supply'])).toEqual(['water_urban']);
  });

  it('files a public administration sector under its area as well', () => {
    expect(worldBankSectorKeys(['Public Administration - Education'])).toEqual([
      'education',
      'public_administration',
    ]);
  });

  it('leaves a retired or unknown name unmapped rather than guessing', () => {
    expect(worldBankSectorKeys(['(Historic)Highways', 'Space Exploration'])).toEqual([]);
  });
});
