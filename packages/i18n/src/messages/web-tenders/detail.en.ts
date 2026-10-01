/** Tender detail page: header band, share actions, deadline, preview gate and the original notice text. */
export const tenderDetailEn = {
  detail: {
    metaDescription: '{noticeType} financed by the {bank}, {country}. Deadline: {deadline}.',
    metaNoDeadline: 'no deadline published',
    breadcrumbHome: 'Home',
    breadcrumbTenders: 'Tenders',
    share: 'Share',
    copied: 'Link copied',
    copyFailed: 'The link could not be copied. Copy it from the address bar.',
    print: 'Print',
    openSource: 'Open on {host}',
    posted: 'Posted {date}',
    updated: 'Updated {date}',
    mirrored: 'Synchronised {time}',
    manualHint:
      'Entered by Pintell’s specialists, who add tenders our bank feeds have not picked up.',
  },
  deadline: {
    title: 'Submission deadline',
    localTime: '{date}, {time}',
    dateOnly: '{date}',
    zone: 'Time zone: {zone}',
    precision: 'How exact: {precision}',
    viewerClock: 'The countdown runs on your device’s clock.',
  },
  preview: {
    title: 'Sign in to read the full notice',
    lead: 'Anyone can browse tenders. Members of a confirmed organization also see:',
    body: 'The full notice text',
    structured: 'Submission details, evaluation criteria, key experts and the cost estimate',
    contacts: 'Every contact, with how reliable each one is',
    tor: 'How to obtain the Terms of Reference',
    project: 'The parent project and its documents',
    award: 'Contract award results with every bidder',
    compliance: 'An eligibility check against your company profile',
    signIn: 'Sign in',
    register: 'Register your organization',
    pendingTitle: 'Full details open once your organization is confirmed',
    pendingBody:
      'An operator reviews every new organization. You will see the full notice as soon as yours is confirmed.',
    pendingLink: 'See the status',
  },
  body: {
    empty: 'The notice was published without text.',
  },
} as const;
