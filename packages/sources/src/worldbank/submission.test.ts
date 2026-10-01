import { describe, expect, it } from 'vitest';

import { worldBankOpportunity } from './opportunity.js';
import { parseNoticeSubmission } from './submission.js';

/** The closing block of two Uzbekistan REOIs of September 2026, names and addresses scrubbed. */
const BY_HAND_OR_MAIL = `<p>Further information can be obtained at the address below during office hours from 09:00 to 18:00 (Tashkent time).</p>
<p>Expressions of Interest, supported by CVs, must be submitted in writing to the address below (in person, by mail, or by e-mail) by 28 September 2026.</p>
<p>INSON PIU under NASP</p><p>Attention: Mr. A. Karimov &ndash; PIU Coordinator.</p>
<p>Address: 3 Amir Temur Street, Tashkent, Uzbekistan, 100060</p><p>Tel.: +998712395976.</p>
<p>Email: piu@example.uz, cc: one@example.org, two@example.org</p>`;

const ELECTRONIC = `<p>Expressions of interest demonstrating relevant qualifications and experience must be delivered electronically to eoi@example.uz by 25 September, 2026.</p>
<p>&nbsp;</p><p>PIU INSON under the NASP</p><p>Attn: Mr. Botir Karimov &ndash; Project Coordinator</p>
<p>Phone: +998 71 239 59 76</p><p>E-mail: eoi@example.uz; cc: one@example.org; two@example.org</p>`;

describe('parseNoticeSubmission', () => {
  it('reads the addressee block after the instruction, copies kept apart', () => {
    expect(parseNoticeSubmission(BY_HAND_OR_MAIL)).toEqual({
      organization: 'INSON PIU under NASP',
      name: 'Mr. A. Karimov',
      role: 'PIU Coordinator',
      address: '3 Amir Temur Street, Tashkent, Uzbekistan, 100060',
      phones: ['+998712395976'],
      emails: ['piu@example.uz'],
      ccEmails: ['one@example.org', 'two@example.org'],
      format: 'in person, by mail, by e-mail',
      language: null,
    });
  });

  it('takes the address in the instruction itself when it names one', () => {
    expect(parseNoticeSubmission(ELECTRONIC)).toMatchObject({
      name: 'Mr. Botir Karimov',
      role: 'Project Coordinator',
      phones: ['+998 71 239 59 76'],
      emails: ['eoi@example.uz'],
      ccEmails: ['one@example.org', 'two@example.org'],
      format: 'by e-mail',
    });
  });

  it('reads unlabelled lines after the addressee as more of the address, not as a name', () => {
    const html = `<p>Expressions of interest must be delivered to the address below by 1 October 2026.</p>
<p>Project Coordination Unit</p><p>Attention: Project Coordinator</p><p>49, Khatai Avenue, AZ1008</p><p>Baku, Azerbaijan</p>
<p>E-mail: pcu@example.az</p>`;
    expect(parseNoticeSubmission(html)).toMatchObject({
      organization: 'Project Coordination Unit',
      name: 'Project Coordinator',
      role: null,
      address: '49, Khatai Avenue, AZ1008, Baku, Azerbaijan',
      emails: ['pcu@example.az'],
    });
  });

  it('reads an addressee introduced with to: and a role in brackets', () => {
    const html =
      '<p>Proposals must be submitted by e-mail to the address below.</p><p>Attention to: Ms. Aziza Karimova (Procurement Specialist)</p>';
    expect(parseNoticeSubmission(html)).toMatchObject({
      name: 'Ms. Aziza Karimova',
      role: 'Procurement Specialist',
    });
  });

  it('keeps prose, contact details and organisations out of the role and the name', () => {
    // OP00468264 and the award notices that asked "attention" of the bidders in prose.
    const html = `<p>Expressions of Interest must be delivered to the Client by e-mail by 27 October 2026.</p>
<p>Expressions of Interest received after this time and date will not be considered.</p>
<p>Executing Agency (Client)</p><p>National Road Administration</p>
<p>Attn: Mrs. Natalia Capatina</p><p>Office 336, Bucuriei str. 12A, MD 2004</p><p>Chisinau, Republic of Moldova</p>
<p>E-mail: nra@example.md</p><p>Website: www.example.md</p><p>[1] JVCA – Joint Venture, Consortium or Association</p>`;
    expect(parseNoticeSubmission(html)).toMatchObject({
      organization: 'Executing Agency (Client), National Road Administration',
      name: 'Mrs. Natalia Capatina',
      role: null,
      address: 'Office 336, Bucuriei str. 12A, MD 2004, Chisinau, Republic of Moldova',
      emails: ['nra@example.md'],
    });
    const lines = (attention: string) =>
      parseNoticeSubmission(
        `<p>Bids must be submitted to the address below.</p><p>${attention}</p>`,
      );
    expect(
      lines('Attention is drawn to the Beneficial Ownership Disclosure Form')?.role,
    ).toBeNull();
    expect(
      lines(
        'Attention: Mr. A. Karimov, Head of Division, Committee for Water Resources of the Ministry of Agriculture',
      )?.role,
    ).toBe('Head of Division');
    expect(
      lines(
        'Attn: Mr. B. Rakhimov, Tajikistan Strengthening Water and Irrigation Management Project',
      )?.role,
    ).toBeNull();
    expect(lines('Attn: 5/1 Shamsi str, 6th floor')?.name).toBeNull();
    expect(lines('Attn: Ms. C. Aliyeva – Coordinator, tel. +994 12 555 0000')?.role).toBe(
      'Coordinator',
    );
  });

  it('skips a heading and reads an unlabelled addressee as a name and a role', () => {
    const html = `<p>Expressions of interest must be delivered to the address below.</p><p>The address(es) referred to above is:</p>
<p>Projects Implementation Unit under the Ministry of Emergency Situations</p><p>Mrs. Toktorbaeva Zhyldyz, PIU Director</p><p>Address: 101/1 Manas ave, Bishkek</p>`;
    expect(parseNoticeSubmission(html)).toMatchObject({
      organization: 'Projects Implementation Unit under the Ministry of Emergency Situations',
      name: 'Mrs. Toktorbaeva Zhyldyz',
      role: 'PIU Director',
    });
  });

  it('finds nothing in a body without a submission instruction', () => {
    expect(parseNoticeSubmission('<p>The Borrower has received financing.</p>')).toBeNull();
  });
});

describe('worldBankOpportunity', () => {
  it('makes a General Procurement Notice upcoming and an invitation current', () => {
    expect(worldBankOpportunity({}, 'General Procurement Notice', '').kind).toBe('upcoming');
    expect(worldBankOpportunity({}, 'Request for Expression of Interest', '').kind).toBe('current');
  });

  it('applies by e-mail when the notice asks for it, the API contact filling gaps', () => {
    const opportunity = worldBankOpportunity(
      { contact_address: '3 Amir Temur Street', contact_ctry_name: 'Uzbekistan' },
      'Request for Expression of Interest',
      ELECTRONIC,
    );
    expect(opportunity.details?.applyChannel).toEqual({ kind: 'email', email: 'eoi@example.uz' });
    expect(opportunity.details?.submission.contact?.address).toBe(
      '3 Amir Temur Street, Uzbekistan',
    );
  });

  it('states nothing for a contract award', () => {
    expect(worldBankOpportunity({ contact_name: 'X' }, 'Contract Award', BY_HAND_OR_MAIL)).toEqual(
      expect.objectContaining({ kind: 'current', details: null }),
    );
  });
});
