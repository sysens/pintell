import { describe, expect, it } from 'vitest';

import { PeriodLines } from './period-lines.js';

/** Two parts of an EBRD Section IV table, one row a line as the document text keeps them. */
const SECTION_IV = [
  'Table 2. Financial Situation',
  'Criteria | Requirement | Participant | Documents Required',
  'Period: from 01/2023 to 12/2025',
  '2.1 Historical Financial Performance | Financial soundness shall be demonstrated by audited statements. | Must meet requirement',
  'Table 3. Experience',
  'Criteria | Requirement | Participant | Documents Required',
  'Single Entity | Joint Venture, Consortium or Association',
  'Period: from 01/2021 to deadline for submission of proposals',
  '3.1 General Experience | A Participant shall demonstrate experience in a minimum of two (2) contracts. | Must meet requirement',
  '3.2 Management Experience | Experience as a main contractor in at least one contract. | Must meet requirement',
  'Table 4. Historical Contract Non-Performance',
  '4.1 History of Non-Performance | A Participant shall not have a consistent history of litigation. | Must meet requirement',
].join('\n');

const periods = () => new PeriodLines(new Map([['section-iv', SECTION_IV]]));

describe('PeriodLines', () => {
  it("finds the period of the quote's part of the table, over the rows before it", () => {
    expect(
      periods().of('section-iv', 'Experience as a main contractor in at least one contract.'),
    ).toBe('Period: from 01/2021 to deadline for submission of proposals');
    expect(
      periods().of(
        'section-iv',
        'Financial soundness shall be demonstrated by audited statements.',
      ),
    ).toBe('Period: from 01/2023 to 12/2025');
  });

  it('finds none past the start of the part: an earlier period is other rows', () => {
    expect(
      periods().of(
        'section-iv',
        'A Participant shall not have a consistent history of litigation.',
      ),
    ).toBe('');
  });

  it('reads a French table: "Période :" and "Tableau" (EBRD-47137876)', () => {
    const french = [
      'Tableau 2. Situation financière',
      'Période : de 01/2023 à 12/2025',
      '2.1 Antécédents | La solidité financière doit être démontrée. | Doit satisfaire au critère',
      'Tableau3. Expérience',
      'Période : de 01/2021 jusqu’à la date de remise des offres',
      "3.2 Expérience spécifique | Expérience en tant que principal entrepreneur d'au moins un marché. | Doit satisfaire",
      'Tableau 4. Antécédents de non-exécution',
      '4.1 Litiges | Un Participant ne doit pas avoir de litiges constants. | Doit satisfaire',
    ].join('\n');
    const lines = new PeriodLines(new Map([['iv-fr', french]]));
    // The line comes back canonical: its curly apostrophe straight.
    expect(
      lines.of('iv-fr', "Expérience en tant que principal entrepreneur d'au moins un marché."),
    ).toBe("Période : de 01/2021 jusqu'à la date de remise des offres");
    expect(lines.of('iv-fr', 'Un Participant ne doit pas avoir de litiges constants.')).toBe('');
  });

  it('finds none for a quote, or a document, it cannot place', () => {
    expect(periods().of('section-iv', 'Not a sentence of this text.')).toBe('');
    expect(periods().of('another', 'Experience as a main contractor.')).toBe('');
    expect(periods().of(null, 'Experience as a main contractor.')).toBe('');
  });
});
