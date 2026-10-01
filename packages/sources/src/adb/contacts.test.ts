import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { parseHtml } from '../html/dom.js';
import { emailsIn } from '../shared/contact-text.js';
import { correspondenceContact } from './contacts.js';
import type { CsrnDataSheet } from './datasheet-parser.js';
import { type CsrnDetail, parseCsrnDetail } from './detail-parser.js';

function profile(): CsrnDetail {
  const parsed = parseCsrnDetail(
    parseHtml(readFileSync(new URL('./__fixtures__/rfp-profile.html', import.meta.url), 'utf8')),
  );
  if (parsed === null) {
    throw new Error('fixture is not a profile');
  }
  return parsed;
}

function sheet(correspondenceName: string): CsrnDataSheet {
  return {
    selectionMethod: '',
    applicablePolicies: [],
    executingAgencyContact: {
      name: 'Ms. Ravi Kiran',
      designation: 'Director',
      organization: 'Ministry of Commerce and Industry',
      address: 'Udyog Bhawan, New Delhi',
      country: 'India',
      phone: 'Phone: +91 11 2306 1234 Fax: +91 11 2306 5678',
      email: 'Email: agency@example.org; cc@example.org',
    },
    counterpartSupport: [],
    counterpartDetails: '',
    fairCompetition: '',
    eligibleCountriesForPersonnel: '',
    proposalValidity: '',
    correspondenceName,
    clarificationDeadline: '',
    financialProposalItems: '',
    contractType: '',
    deliverables: [],
    provisionalSums: [],
    contingency: '',
    maximumBudget: '',
    proposalDeadline: '',
    minimumTechnicalScore: '',
    expectedNegotiationDate: '',
    expectedCommencementDate: '',
  };
}

describe('correspondenceContact', () => {
  it('completes the addressee from the executing agency contact of the same name', () => {
    expect(correspondenceContact(profile(), sheet('Ravi Kiran'))).toEqual({
      name: 'Ravi Kiran',
      role: 'Director',
      organization: 'Ministry of Commerce and Industry',
      address: 'Udyog Bhawan, New Delhi',
      phones: ['+91 11 2306 1234', 'Fax +91 11 2306 5678'],
      emails: ['agency@example.org', 'cc@example.org'],
      ccEmails: [],
    });
  });

  it('names an addressee the CSRN describes nowhere else, by name alone', () => {
    expect(correspondenceContact(profile(), sheet('Md. Sohel Rana'))).toMatchObject({
      name: 'Md. Sohel Rana',
      role: null,
      emails: [],
    });
  });

  it('falls back to the contact for inquiries when there is no data sheet', () => {
    expect(correspondenceContact(profile(), null)).toMatchObject({
      name: 'Aanchal Garg Karanth',
      role: 'Senior Economics Officer',
    });
  });

  it('reads every address in a printed e-mail line once', () => {
    expect(emailsIn('Email: a@example.org; a@example.org, b@example.org')).toEqual([
      'a@example.org',
      'b@example.org',
    ]);
  });
});
