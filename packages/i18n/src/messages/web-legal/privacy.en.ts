/** Privacy notice, including the usage-statistics preference control. */
export const legalPrivacyEn = {
  privacy: {
    metaTitle: 'Privacy notice',
    metaDescription: 'What personal data Pintell processes, why, and what choices you have.',
    title: 'Privacy notice',
    intro:
      'This notice explains what personal data Pintell processes, why, and what choices you have.',
    collectedTitle: 'What we collect',
    collectedBody:
      'Account data (your name and e-mail address or phone number), handled by our sign-in provider; organization data you enter (name, type, country and company profile); documents you upload; and, only with your consent, page-view statistics.',
    publicTitle: 'Data from public notices',
    publicBody:
      'Tender notices name procurement officials and bank staff with their work contact details; the banks and borrowers publish these themselves. We show them only with the notice or project they belong to, keep professional information only, and remove an entry on a justified request.',
    vendorTitle: 'Company data and consent',
    vendorBody:
      'Company data is processed on the basis of the confirmation you give when you set up the organization: that you may share it with us. It is used to check eligibility and to prepare bids, and it is visible only to members of your organization and to the operators who review organizations.',
    processorsTitle: 'Service providers',
    processorsBody:
      'We use Clerk for sign-in, Sentry for error reports and, only with your consent, PostHog for usage statistics. Each processes data on our behalf under its own data-processing terms.',
    cookiesTitle: 'Cookies',
    cookiesBody:
      'Essential cookies keep you signed in and remember your language. Statistics cookies are set only after you allow them, and never when your browser sends a Do Not Track signal.',
    retentionTitle: 'How long we keep data',
    retentionBody:
      'Account and organization data are kept while your organization uses Pintell and deleted on request afterwards, except for records the law requires us to keep.',
    rightsTitle: 'Your rights',
    rightsBody:
      'You can ask for a copy of your data, its correction or its deletion, and you can withdraw consent at any time.',
    contactBody: 'Requests and questions about privacy: {email}',
    preferenceTitle: 'Usage statistics',
    preferenceGranted: 'Usage statistics are allowed on this device.',
    preferenceDenied: 'Usage statistics are switched off on this device.',
    preferenceUnset: 'You have not chosen yet; statistics stay off until you allow them.',
    preferenceUnavailable: 'Usage statistics are not collected on this site.',
    preferenceDnt: 'Your browser asks sites not to track you, so statistics stay off.',
    allow: 'Allow statistics',
    deny: 'Switch statistics off',
  },
} as const;
