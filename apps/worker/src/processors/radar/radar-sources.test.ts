import { describe, expect, it } from 'vitest';

import { parsePanelCountries, parsePanelPage } from './radar-sources.js';

// Shapes of the Panel's two pages as served in December 2026, trimmed to two cases.
const settings = {
  extractCases: {
    '1426': 'Energy Loss Reduction Project (Request from Uzbekistan)',
    '1086': 'High Priority Roads Reopening and Maintenance (2nd Additional Financing) (P153836)',
  },
  cases_fiscal_years: { '2010': ['1426'], '2018': ['1086'] },
  regional_data: { '2018': { Africa: ['1086'] } },
  processingHistory_data: { 'Requests Received': 197, '2018': { Registered: ['1086'] } },
};
const DATA_PAGE = `<html><script type="application/json" data-drupal-selector="drupal-settings-json">${JSON.stringify(settings)}</script></html>`;
const row = (title: string, country: string) => `<tr>
  <td headers="view-field-case-case-no-table-column" class="views-field views-field-field-case-case-no">7        </td>
  <td headers="view-title-table-column" class="views-field views-field-title"><a href="/panel-cases/x" hreflang="en">${title}</a>        </td>
  <td headers="view-field-case-country-table-column" class="views-field views-field-field-case-country">${country}        </td>
</tr>`;
const LIST_PAGE = `<table><tbody>${row('Energy Loss Reduction Project (Request from Uzbekistan)', 'Uzbekistan')}${row('High Priority Roads Reopening and Maintenance (2nd Additional Financing) (P153836)', 'Congo, Democratic Republic of')}</tbody></table>`;

describe('Inspection Panel register', () => {
  it('takes each case’s country from the case list, its id from the title', () => {
    const cases = parsePanelPage(DATA_PAGE, parsePanelCountries(LIST_PAGE));
    expect(cases).toEqual([
      expect.objectContaining({
        id: '1086',
        country: 'Congo, Democratic Republic of',
        year: 2018,
        stage: 'Registered',
        projectIds: ['P153836'],
      }),
      expect.objectContaining({
        id: '1426',
        country: 'Uzbekistan',
        year: 2010,
        stage: 'Request received',
        projectIds: [],
      }),
    ]);
  });

  it('refuses a case list without rows rather than storing cases without countries', () => {
    expect(() => parsePanelCountries('<html></html>')).toThrow('no rows');
  });
});
