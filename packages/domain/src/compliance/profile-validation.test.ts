import { describe, expect, it } from 'vitest';

import { profileIssues } from './profile-validation.js';

describe('profileIssues', () => {
  const stored = new Set(['d1']);

  it('accepts a profile whose codes, evidence and contracts are in order', () => {
    expect(
      profileIssues(
        {
          scalars: { ownership_type: 'private_domestic', working_languages: ['en', 'ru'] },
          collections: {
            contracts: [
              { contract_number: 'SWS/CS/01', firm_role: 'jv_lead', evidence_ids: ['d1'] },
              { contract_number: 'SWS/CS/02', services: ['project_management'] },
            ],
          },
          evidence: { date_established: ['d1'] },
        },
        stored,
      ),
    ).toEqual([]);
  });

  it('names every field to correct: foreign evidence, free text in a code, a contract twice', () => {
    const issues = profileIssues(
      {
        scalars: { ownership_type: 'private' },
        collections: {
          contracts: [
            { contract_number: 'SWS/CS/01', firm_role: 'leader', evidence_ids: ['d9'] },
            { contract_number: ' sws/cs/01 ', services: ['supervision'] },
          ],
        },
        evidence: { date_established: ['d2'] },
      },
      stored,
    );
    expect(issues).toEqual([
      { path: ['scalars', 'ownership_type'], code: 'unknown_code' },
      { path: ['evidence', 'date_established'], code: 'unknown_evidence' },
      { path: ['collections', 'contracts', 0, 'firm_role'], code: 'unknown_code' },
      { path: ['collections', 'contracts', 0, 'evidence_ids'], code: 'unknown_evidence' },
      { path: ['collections', 'contracts', 1, 'services'], code: 'unknown_code' },
      { path: ['collections', 'contracts', 1, 'contract_number'], code: 'duplicate_contract' },
    ]);
  });

  it('leaves fields it does not know alone: the profile is open', () => {
    expect(
      profileIssues({ scalars: { iso_9001: true }, collections: { other: [{ x: 'y' }] } }, stored),
    ).toEqual([]);
  });
});
