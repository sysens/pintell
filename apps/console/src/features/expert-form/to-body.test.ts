import type { SaveExpertInput } from '@pintell/api-client';
import { expertInputSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import {
  emptyDraft,
  newCertificate,
  newEducation,
  newExperience,
  newLanguage,
  newMembership,
  type ExpertDraft,
} from './draft';
import { prepareDraft, richTextOrNull } from './to-body';
import { checkDraft } from './validate';

const acme = { id: 'acme', name: 'Acme' };

function filledDraft(): ExpertDraft {
  return {
    ...emptyDraft('cat-1'),
    fullName: '  Ann Lee ',
    briefInfo: '   ',
    about: ' Water engineer. ',
    contactInfo: '',
    linkedinUrl: ' https://www.linkedin.com/in/ann-lee ',
    jobs: [{ id: 'job-1', name: 'Team leader' }],
    skills: [{ id: 'skill-1', name: 'Hydrology' }],
    experiences: [
      newExperience(),
      {
        ...newExperience(),
        company: acme,
        startDate: '2019-01-01',
        informationHtml: '<p>Led the <strong>design</strong> team.</p>',
      },
      { ...newExperience(), informationHtml: '<p></p>' },
    ],
    educations: [
      { ...newEducation(), degree: 'master', fieldOfStudy: ' Hydrology ', grade: '  ' },
      newEducation(),
    ],
    languages: [newLanguage(), { ...newLanguage(), language: { id: 'en', name: 'English' } }],
    organizations: [newMembership()],
    certificates: [
      { ...newCertificate(), certificate: { id: 'pmp', name: 'PMP' }, credentialId: '  ' },
    ],
  };
}

function bodyOf(draft: ExpertDraft): SaveExpertInput {
  const check = checkDraft(draft);
  if (!check.ok) {
    throw new Error('Expected the draft to be valid.');
  }
  return check.body;
}

describe('prepareDraft', () => {
  it('drops rows nobody typed into, including a description left as an empty paragraph', () => {
    const draft = filledDraft();
    const { candidate, rowKeys } = prepareDraft(draft);
    expect(candidate.experiences).toHaveLength(1);
    expect(candidate.educations).toHaveLength(1);
    expect(candidate.languages).toHaveLength(1);
    expect(candidate.organizations).toEqual([]);
    expect(candidate.certificates).toHaveLength(1);
    // Problems of the kept rows still find their way back to the draft row.
    expect(rowKeys.experiences).toEqual([draft.experiences[1]?.key]);
    expect(rowKeys.languages).toEqual([draft.languages[1]?.key]);
  });

  it('trims text and sends null for anything left empty', () => {
    const { candidate } = prepareDraft(filledDraft());
    expect(candidate.fullName).toBe('Ann Lee');
    expect(candidate.briefInfo).toBeNull();
    expect(candidate.about).toBe('Water engineer.');
    expect(candidate.contactInfo).toBeNull();
    expect(candidate.linkedinUrl).toBe('https://www.linkedin.com/in/ann-lee');
    expect(candidate.experiences[0]).toEqual({
      companyId: 'acme',
      jobTitleId: null,
      regionId: null,
      startDate: '2019-01-01',
      endDate: null,
      informationHtml: '<p>Led the <strong>design</strong> team.</p>',
    });
    expect(candidate.educations[0]).toEqual({
      degree: 'master',
      institutionId: null,
      fieldOfStudy: 'Hydrology',
      startDate: null,
      endDate: null,
      grade: null,
      description: null,
    });
    expect(candidate.languages[0]).toEqual({ languageId: 'en', level: null, proficiency: null });
    expect(candidate.certificates[0]).toEqual({
      certificateId: 'pmp',
      issuerId: null,
      issuedOn: null,
      credentialId: null,
      purpose: null,
    });
  });
});

describe('the request body', () => {
  it('is a full replace the contract accepts, with every field but roleSlugs', () => {
    const body = bodyOf(filledDraft());
    expect(expertInputSchema.safeParse(body).success).toBe(true);
    expect(Object.keys(body).sort()).toEqual(
      [
        'about',
        'briefInfo',
        'categoryId',
        'certificates',
        'contactInfo',
        'educations',
        'experiences',
        'fullName',
        'jobIds',
        'languages',
        'linkedinUrl',
        'organizations',
        'photoKey',
        'skillIds',
      ].sort(),
    );
    expect(body.jobIds).toEqual(['job-1']);
    expect(body.skillIds).toEqual(['skill-1']);
    expect(body.organizations).toEqual([]);
  });

  it('keeps the photo key it was given and sends null once the photo is removed', () => {
    expect(bodyOf({ ...filledDraft(), photoKey: 'experts/ann.webp' }).photoKey).toBe(
      'experts/ann.webp',
    );
    expect(bodyOf({ ...filledDraft(), photoKey: null }).photoKey).toBeNull();
  });
});

describe('richTextOrNull', () => {
  it('treats markup without visible text as empty', () => {
    expect(richTextOrNull(null)).toBeNull();
    expect(richTextOrNull('<p></p>')).toBeNull();
    expect(richTextOrNull('<p>&nbsp;</p><ul><li><p> </p></li></ul>')).toBeNull();
    expect(richTextOrNull('<p>Kept</p>')).toBe('<p>Kept</p>');
  });
});
