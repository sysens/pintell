import { describe, expect, it } from 'vitest';

import { input } from './__fixtures__/inputs.js';
import { inspectionPanel } from './project-context.js';

// Titles and countries as the Panel's register printed them, December 2026.
const panel = (id: string, title: string, country: string, year: number) => ({
  id,
  title,
  country,
  year,
  stage: 'Registered',
  url: `https://www.inspectionpanel.org/node/${id}`,
  projectIds: [],
});
const project = (name: string, country: string) => {
  const base = input().project;
  return base === null ? null : { ...base, id: 'P000001', name, country };
};

describe('Inspection Panel by name, document and country', () => {
  it('ties a case without a project id by the project’s name in the same country, for a person to confirm', () => {
    // A request from Uzbekistan about P089244, a Tajik project; the Panel lists it under Tajikistan.
    const energy = panel(
      '1426',
      'Energy Loss Reduction Project (Request from Uzbekistan)',
      'Tajikistan',
      2010,
    );
    const result = inspectionPanel(
      input({
        panelCases: [energy],
        project: project('Energy Loss Reduction Project', 'Tajikistan'),
      }),
    );
    expect(result).toMatchObject({ outcome: 'signal', severity: 'medium' });
    expect(result.findings[0]).toMatchObject({
      kind: 'inspection_panel_case',
      confidence: 'human_check',
      facts: { matchedBy: 'name', country: 'Tajikistan' },
    });
    const elsewhere = inspectionPanel(
      input({
        panelCases: [energy],
        project: project('Energy Loss Reduction Project', 'Uzbekistan'),
      }),
    );
    expect(elsewhere).toMatchObject({ outcome: 'clear' });
    // Every distinctive word of the name, not four in five: another state's project stays apart.
    const madhya = panel(
      '1311',
      'Madhya Pradesh Water Sector Restructuring Project (2011) (Second Request)',
      'India',
      2011,
    );
    const uttar = inspectionPanel(
      input({
        panelCases: [madhya],
        project: project('IN Uttar Pradesh Water Sector Restructuring Project Phase 2', 'India'),
      }),
    );
    expect(uttar.findings.map((item) => item.kind)).toEqual(['inspection_panel_country']);
  });

  it('never ties a generic name; the country’s other cases are context only', () => {
    const power = panel('1536', 'Power Development Project', 'Nepal', 2004);
    const arun = panel(
      '1686',
      'Arun III Proposed Hydroelectric Project and Restructuring of IDA Credit',
      'Nepal',
      1995,
    );
    const result = inspectionPanel(
      input({ panelCases: [arun, power], project: project('Power Development Project', 'Nepal') }),
    );
    expect(result).toMatchObject({ outcome: 'signal', severity: 'info' });
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({
      kind: 'inspection_panel_country',
      facts: { country: 'Nepal', cases: 2, latest: 'Power Development Project', latestYear: 2004 },
    });
    expect(result.findings[0]?.evidence).toHaveLength(2);
  });

  it('reads the Panel’s documents in the project’s Documents & Reports listing', () => {
    const result = inspectionPanel(
      input({
        panelCases: [],
        panelDocuments: [
          {
            id: '000094946_01',
            title:
              'Cameroon - Petroleum Development and Pipeline Project : Inspection Panel notice of registration',
            docType: 'Inspection Panel Notice of Registration',
            docDate: '2001-10-05',
            url: 'https://documents.worldbank.org/x.pdf',
          },
        ],
      }),
    );
    expect(result).toMatchObject({ outcome: 'signal', severity: 'medium' });
    expect(result.findings[0]).toMatchObject({
      kind: 'inspection_panel_document',
      confidence: 'verified',
      facts: { docType: 'Inspection Panel Notice of Registration', date: '2001-10-05' },
    });
  });
});
