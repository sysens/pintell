/**
 * What the risk block says around its signals (docs/RADAR.md): the Bank rule
 * beside a check, why it has its level, what the reader can do, what the
 * radar does not check, how fresh its sources are, and a project's notices
 * by level. The vendor's own step exists only where one is known; the
 * question for the buyer comes from the decision card's list.
 */
export const tenderRadarGuideEn = {
  radarGuide: {
    whatToDo: 'What to do',
    ask: 'Ask the buyer: {question}',
    why: 'Why {level}',
    rule: {
      title: 'Bank rule: {paragraph}',
      open: 'Open the Regulations (PDF)',
      olderEdition:
        'This notice cites edition {edition} of the Regulations: its paragraph numbers may differ from these.',
    },
    action: {
      submission_period:
        'Start the expression of interest at once, and ask in writing for more time if you need it.',
      deadline_text:
        'Work to the earlier date until the buyer confirms in writing which one holds.',
      reference_text: 'Rely on the notice text until the buyer confirms in writing.',
      contact_email_text: 'Rely on the notice text until the buyer confirms in writing.',
      webmail_contact:
        'Confirm the address with the agency by phone, and never send a bid or a payment to an address that is not in the official documents.',
      amendment:
        'Read the amendment in full: the deadline, the requirements or the terms of reference may have changed.',
      retender:
        'Read the earlier round’s notices to learn why it failed: no response, a cancellation or a complaint.',
      restrictive_criteria: 'Raise the criterion in a clarification request before the deadline.',
      single_bid: 'Read the award notice before concluding: some list only the winner.',
      mass_rejection: 'Prepare every form, guarantee and CV exactly as the documents ask.',
      mass_rejection_share: 'Prepare every form, guarantee and CV exactly as the documents ask.',
      sanctioned_participant:
        'A namesake can be another firm: compare the country, address and registration number before you act.',
      sanctioned_participants:
        'A namesake can be another firm: compare the country, address and registration number before you act.',
      supplier_concentration: 'Look at who bid in the buyer’s earlier tenders before you decide.',
      short_submission_share: 'Keep your documents ready: this buyer often allows little time.',
      award_anomalies: 'Expect the buyer to run this tender the same way.',
      isr_rating:
        'Expect closer Bank supervision and slower approvals, and check the payment terms.',
      disbursement_lag:
        'Expect rushed delivery, a cut in scope or a cancellation, and protect your payment terms.',
      closing_extension: 'Check that your contract ends before the project’s current closing date.',
      idle_financing: 'Find out which financing line pays your contract.',
      team_lead_change: 'Allow for new priorities or slower no-objections in your schedule.',
      inspection_panel:
        'Read the case: it may concern affected people and safeguards your work must respect.',
    },
    manual: {
      title: 'What the radar does not check',
      lead: 'Check these by hand before you bid.',
      items: {
        amendments: {
          name: 'Contract amendments',
          how: 'The Bank does not publish them as data. Ask in a clarification request, and read the audit reports among the project’s documents.',
        },
        links: {
          name: 'Address and phone links',
          how: 'Compare the addresses and phones of bidders, the agency’s staff and its consultants in award notices with national company registers.',
        },
        owners: {
          name: 'Beneficial owners and politically exposed persons',
          how: 'Where an award notice names the winner’s owners, check them against national lists of politically exposed persons and the press.',
        },
        media: {
          name: 'Adverse media',
          how: 'Search local news and OCCRP for the agency, its head and the firms that usually win.',
        },
        banks: {
          name: 'ADB and EBRD debarment lists',
          how: 'The lists the radar reads, the IDB’s and the World Bank’s own, carry only their cross-debarments. Search the winners and your partners on ADB’s sanctions list and EBRD’s ineligible entities page.',
        },
        step: {
          name: 'Procurement plan and STEP',
          how: 'STEP is not public. The latest procurement plan is among the project’s documents.',
        },
      },
    },
    sources: {
      panelAsOf: 'Inspection Panel register of {date}',
      sanctionsAsOf: 'Debarment lists (IDB and World Bank) of {date}, the older list’s date',
      stale: '{source}: out of date, older than {days} days',
    },
    project: {
      checked:
        '{count, plural, =0 {No notice of this project is checked under the current rules yet.} one {# notice checked:} other {# notices checked:}}',
      quiet: '{count, plural, one {# without a signal} other {# without a signal}}',
      high: 'Flagged high:',
      allHigh: '{count, plural, one {# high notice in the list} other {all # in the list}}',
    },
  },
} as const;
