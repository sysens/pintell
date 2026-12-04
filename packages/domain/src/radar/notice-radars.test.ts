import { describe, expect, it } from 'vitest';

import { notice } from './__fixtures__/inputs.js';
import { shiftYears, businessDaysBetween } from './dates.js';
import { textDeadline } from './deadline-text.js';
import {
  amendment,
  contactEmailText,
  deadlineText,
  referenceText,
  webmailContact,
} from './notice-facts.js';
import { submissionPeriod } from './notice-period.js';
import { amendmentMarker, isWebmail } from './notice-text.js';

const WASIS =
  'Expressions of Interest in electronic form must be submitted by 16:00 (Tashkent time) on November 12, 2026, to the following email address: wasis@uzsuv.uz. Late submissions will be rejected.';

describe('textDeadline', () => {
  it('reads an English deadline with the clock before the date and the zone', () => {
    expect(textDeadline(WASIS)).toMatchObject({
      date: '2026-11-12',
      time: '16:00',
      zone: '(Tashkent time)',
    });
  });

  it('reads French, Spanish and Russian deadlines', () => {
    expect(
      textDeadline(
        'Les manifestations doivent être déposées au plus tard le 03 décembre 2026 à 10 h 30 GMT.',
      ),
    ).toMatchObject({
      date: '2026-12-03',
      time: '10:30',
    });
    expect(
      textDeadline(
        'Las expresiones de interés deberán presentarse a más tardar el 5 de enero de 2027 a las 15:00.',
      ),
    ).toMatchObject({
      date: '2027-01-05',
    });
    expect(
      textDeadline(
        'Заявки принимаются не позднее 10 декабря 2026 г. до 15:00 по времени Ташкента.',
      ),
    ).toMatchObject({
      date: '2026-12-10',
      time: '15:00',
    });
  });

  it('takes the new date of an extension and ignores meeting dates', () => {
    const text =
      'The deadline for submitting EoIs is extended from November 23, 2026 16:00 to December 9, 2026 16:00. A pre-bid conference will be held on December 1, 2026.';
    expect(textDeadline(text)).toMatchObject({ date: '2026-12-09' });
    expect(textDeadline('The project was signed on March 3, 2025.')).toBeNull();
  });

  it('skips the issue date under a "Supply, Delivery" title and reads "11 th January , 2027" (OP00485412)', () => {
    const text =
      'Contract Title: Supply, Delivery, Installation and Commissioning of Mammograms Grant No: E336-MW Project ID No : P505187 Issue Date: 26th November, 2026 . The Government of Malawi has received financing. Bids must be deposited in the tender box at or before 10:00 hours local time on 11 th January , 2027.';
    expect(textDeadline(text)).toMatchObject({ date: '2027-01-11', time: '10:00' });
    expect(
      textDeadline('Issue Date: 26th November, 2026 for the supply and delivery of goods.'),
    ).toBeNull();
  });

  it('reads 16h00, 15-00 and 4:00 PM clocks', () => {
    expect(textDeadline('submitted by September 10, 2026 16h00 Bishkek time')?.time).toBe('16:00');
    expect(textDeadline('must be received no later than 12.10.2026, 15-00')?.time).toBe('15:00');
    expect(textDeadline('deadline: 4:00 PM on 20 October 2026')?.time).toBe('16:00');
  });
});

describe('dates', () => {
  it('counts business days after the start up to the end, weekends out', () => {
    // Sun 6 Sep → Thu 10 Sep 2026: Mon, Tue, Wed, Thu.
    expect(businessDaysBetween('2026-09-06', '2026-09-10')).toBe(4);
    expect(businessDaysBetween('2026-09-10', '2026-09-06')).toBe(0);
  });

  it('moves 29 February to 28 February instead of failing', () => {
    expect(shiftYears('2028-02-29', -5)).toBe('2023-02-28');
  });
});

describe('submissionPeriod', () => {
  it('flags an EOI period under ten business days (OP00463901: four days)', () => {
    const result = submissionPeriod(
      notice({ noticeDate: '2026-09-06', deadlineDate: '2026-09-10', methodCode: 'CQS' }),
    );
    expect(result).toMatchObject({ outcome: 'signal', severity: 'high' });
    expect(result.findings[0]?.facts).toMatchObject({ businessDays: 4, minimum: 10 });
  });

  it('leaves individual consultants out: the Regulations set them no minimum', () => {
    expect(submissionPeriod(notice({ methodCode: 'INDV' }))).toMatchObject({
      outcome: 'not_applicable',
      reason: 'individual_consultant',
    });
  });

  it('does not measure an amended notice from the amendment date', () => {
    const amended = notice({
      noticeDate: '2024-07-16',
      deadlineDate: '2024-07-26',
      bodyText:
        'Original EoI submission deadline: July 12, 2024, extended deadline: July 26, 2024. REQUEST FOR EXPRESSIONS OF INTEREST',
    });
    expect(submissionPeriod(amended)).toMatchObject({
      outcome: 'not_applicable',
      reason: 'amended_publication_date',
    });
  });

  it('measures an amended notice from the date it restates', () => {
    const amended = notice({
      noticeDate: '2026-11-25',
      deadlineDate: '2026-12-09',
      bodyText:
        'This is in reference to the EoI dated November 20, 2026. The deadline for submitting EoIs is extended from November 23, 2026 16:00 to December 9, 2026 16:00.',
    });
    // Thirteen weekdays, less Uzbekistan's Constitution Day on 8 December.
    expect(submissionPeriod(amended)).toMatchObject({
      outcome: 'clear',
      checked: { published: '2026-11-20', businessDays: 12, holidays: 1 },
    });
  });

  it('reads the deadline from the text when the field is a placeholder', () => {
    const placeholder = notice({
      noticeDate: '2026-10-29',
      deadlineDate: '2026-10-29',
      bodyText: WASIS,
    });
    expect(submissionPeriod(placeholder)).toMatchObject({
      outcome: 'clear',
      checked: { deadline: '2026-11-12' },
    });
  });

  it('applies the 30-day rule to an international RFB under the Regulations only', () => {
    const body =
      'Bidding will be conducted through international competitive procurement using a Request for Bids (RFB) as specified in the World Bank’s “Procurement Regulations for IPF Borrowers” September 2023.';
    const short = notice({
      noticeType: 'Invitation for Bids',
      methodCode: 'RFB',
      noticeDate: '2026-09-01',
      deadlineDate: '2026-09-29',
      bodyText: body,
    });
    const result = submissionPeriod(short);
    expect(result).toMatchObject({ outcome: 'signal', severity: 'medium' });
    expect(result.findings[0]?.facts).toMatchObject({ businessDays: 20, minimum: 30 });
    const national = notice({
      noticeType: 'Invitation for Bids',
      methodCode: 'RFB',
      bodyText: body.replace('international', 'national'),
    });
    expect(submissionPeriod(national)).toMatchObject({
      outcome: 'not_applicable',
      reason: 'no_rule_for_method',
    });
  });
});

describe('notice facts', () => {
  it('reports a text deadline earlier than the field as high', () => {
    const result = deadlineText(notice({ deadlineDate: '2026-11-15', bodyText: WASIS }));
    expect(result).toMatchObject({ outcome: 'signal', severity: 'high' });
    expect(
      deadlineText(notice({ deadlineDate: '2026-11-12', deadlineTime: '16:00', bodyText: WASIS })),
    ).toMatchObject({ outcome: 'clear' });
  });

  it('notes a field clock the text does not state', () => {
    const bodyText = 'Expressions of interest must be delivered by November 12, 2026 to the PIU.';
    expect(
      deadlineText(notice({ deadlineDate: '2026-11-12', deadlineTime: '16:00', bodyText })),
    ).toMatchObject({
      outcome: 'signal',
      severity: 'low',
      findings: [
        { kind: 'deadline_time_not_stated', facts: { fieldTime: '16:00', textTime: null } },
      ],
    });
    expect(
      deadlineText(notice({ deadlineDate: '2026-11-12', deadlineTime: null, bodyText })),
    ).toMatchObject({ outcome: 'clear' });
  });

  it('compares references and e-mails between fields and text', () => {
    const body = 'Reference No.: KSP-QS-02/2. Send to wasis@uzsuv.uz';
    expect(referenceText(notice({ bidReference: 'KSP-CQS-02/2', bodyText: body }))).toMatchObject({
      outcome: 'signal',
      severity: 'low',
    });
    expect(referenceText(notice({ bidReference: 'KSP-QS-02/2', bodyText: body }))).toMatchObject({
      outcome: 'clear',
    });
    expect(
      contactEmailText(notice({ contactEmail: 'shavkat@gmail.com', bodyText: body })),
    ).toMatchObject({ outcome: 'signal', severity: 'medium' });
  });

  it('rates a webmail address higher where submissions go to it', () => {
    expect(isWebmail('kred.pmo@gmail.com')).toBe(true);
    expect(isWebmail('piu@mail.ru')).toBe(true);
    expect(isWebmail('wasis@uzsuv.uz')).toBe(false);
    const result = webmailContact(
      notice({
        contactEmail: null,
        bodyText:
          'Expressions of Interest should be submitted, in English, electronically to kred.pmo@gmail.com by September 10, 2026.',
      }),
    );
    expect(result).toMatchObject({ outcome: 'signal', severity: 'medium' });
  });

  it('flags a clean notice whose buyer used webmail in its other notices', () => {
    const clean = notice({
      id: 'OP3',
      contactEmail: 'piu@agency.uz',
      bodyText: 'Send to piu@agency.uz',
    });
    const earlier = notice({
      id: 'OP1',
      noticeDate: '2026-03-01',
      contactEmail: 'kred.pmo@gmail.com',
      bodyText: 'Questions to kred.pmo@gmail.com.',
    });
    const award = notice({ id: 'OP2', noticeType: 'Contract Award', contactEmail: 'x@mail.ru' });
    const result = webmailContact(clean, [earlier, award, clean]);
    expect(result).toMatchObject({
      outcome: 'signal',
      severity: 'low',
      findings: [
        {
          kind: 'webmail_contact_buyer',
          facts: { emails: 'kred.pmo@gmail.com', notices: 1, latest: 'OP1' },
          evidence: [{ noticeId: 'OP1' }],
        },
      ],
    });
    expect(webmailContact(clean, [award, clean])).toMatchObject({ outcome: 'clear' });
    const submitTo = notice({
      id: 'OP4',
      noticeDate: '2026-04-01',
      contactEmail: null,
      bodyText: 'Expressions of interest must be delivered to kred.pmo@gmail.com by May 1.',
    });
    expect(webmailContact(clean, [earlier, submitTo, clean])).toMatchObject({
      severity: 'medium',
      findings: [{ kind: 'webmail_contact_buyer', facts: { notices: 2, latest: 'OP4' } }],
    });
  });

  it('finds amendment markers at the top only', () => {
    expect(
      amendmentMarker('Extension of the deadline CONSULTING SERVICES: export missions')?.marker,
    ).toBe('Extension of the deadline');
    expect(
      amendmentMarker(
        'REQUEST FOR EXPRESSIONS OF INTEREST Project: CEBU Source: IDA. Assignment Title: Amendment (Update) of the Feasibility Study',
      ),
    ).toBeNull();
    expect(amendmentMarker('Адаптация к изменению климата и устойчивое земледелие')).toBeNull();
    expect(
      amendment(notice({ bodyText: 'Amendment No. 1 To Request for Bid FOR Procurement of AMIS' })),
    ).toMatchObject({ outcome: 'signal', severity: 'info' });
  });
});
