/** Pricing and About pages of apps/web. */
export const webPagesEn = {
  pricing: {
    metaTitle: 'Pricing',
    metaDescription:
      'Pintell Standard and Enterprise plans: tender monitoring, eligibility checks, archive search and competitor intelligence for vendors of development-bank projects.',
    title: 'Pricing',
    lead: 'Pintell is sold per organization, per year. Access opens after an operator confirms your organization.',
    plansHeading: 'Plans',
    eyebrow: 'For bid teams',
    recommended: 'Recommended',
    compareTitle: 'Compare plans',
    compareLead: 'Enterprise includes everything in Standard.',
    compareFeature: 'Feature',
    included: 'Included',
    notIncluded: 'Not included',
    faqTitle: 'Questions before you register',
    faqFreeQuestion: 'What can I use without paying?',
    faqFreeAnswer:
      'Browsing open tenders and their key facts is open to everyone. Member sections, such as the eligibility check, contacts, documents, chat and alerts, open once your organization is confirmed.',
    faqConfirmationQuestion: 'Why does an operator confirm my organization?',
    faqDataQuestion: 'What exactly am I paying for?',
    faqSeatsQuestion: 'Can colleagues use the same subscription?',
    faqSourcesQuestion: 'Which banks does Pintell cover?',
    faqSourcesAnswer:
      'The World Bank, the Asian Development Bank and the EBRD. The data sources page lists each publisher and its licence.',
    featuresLabel: 'Included',
    standardName: 'Standard',
    standardPrice: 'from $800 per year',
    standardAudience:
      'For consulting firms, contractors and suppliers bidding on World Bank, ADB and EBRD tenders.',
    standardMonitoring: 'Live monitoring of World Bank, ADB and EBRD tenders',
    standardAlerts: 'Saved searches with alerts',
    standardCompliance: 'Eligibility check with a quoted source for every requirement',
    standardChat: 'Questions answered from the notice archive, with citations',
    standardCompetitors: 'Competitor intelligence: awards, bidders and companies',
    standardContacts: 'Contacts, Terms of Reference and project documents',
    enterpriseName: 'Enterprise',
    enterprisePrice: 'Priced per agreement',
    enterpriseAudience:
      'For larger bid teams, associations and advisers who work for several companies.',
    enterpriseEverything: 'Everything in Standard',
    enterpriseExperts: 'Expert sourcing for key positions',
    enterpriseSeats: 'Multiple seats with organization roles',
    enterpriseWhiteLabel: 'White-label reports for your own clients',
    enterpriseSupport: 'Onboarding and priority support',
    register: 'Register',
    contact: 'Contact us',
    noteConfirmation:
      'Every organization is confirmed by an operator before member sections open; payment terms are agreed after confirmation.',
    noteData:
      'Tender data is public and mirrored from the banks. What you pay for is the reading, checking and monitoring built on top of it.',
    noteSeats: 'Standard covers one organization; invite the colleagues who work on your bids.',
  },
  about: {
    metaTitle: 'About Pintell',
    metaDescription:
      'Pintell is a procurement-intelligence service for vendors bidding on World Bank, ADB and EBRD tenders.',
    title: 'About Pintell',
    eyebrow: 'Company',
    lead: 'Pintell helps consulting firms, contractors and suppliers find development-bank tenders they can win, and understand what each one requires.',
    whatTitle: 'What Pintell does',
    whatBody:
      'We mirror procurement notices from the World Bank, the Asian Development Bank and the EBRD, read the qualification requirements in the notices and their documents, and compare them with the profile of your company. The result is a list of requirements with a verdict for each and the sentence it came from.',
    principlesTitle: 'How we work',
    principleQuotes:
      'Every requirement shown to a vendor carries a verbatim quote from its source. If a quote cannot be found in the document, the requirement is not shown.',
    principleDeadlines:
      'Deadlines are pinned to an exact moment only when the notice allows it; otherwise the page says how exact the time is.',
    principleCurrency:
      'Amounts in different currencies are never compared without an exchange rate. Without one the verdict is “unknown”, not a guess.',
    principlePrivacy:
      'Documents your organization uploads stay private to it. Other organizations never see them.',
    sourcesTitle: 'Where the data comes from',
    sourcesBody:
      'All tender data comes from notices the banks and borrowers publish. Each notice page links to its original, and the data sources page lists the publishers and their licences.',
    sourcesLink: 'Data sources',
    contactTitle: 'Contact',
    contactBody: 'Write to us at {email}.',
  },
} as const;
