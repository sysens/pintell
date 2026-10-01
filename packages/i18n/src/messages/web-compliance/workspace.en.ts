/** The compliance page's frame: what it was read from, as whom, how, and what it does not claim. */
export const complianceWorkspaceEn = {
  readFrom: {
    label: 'Read from:',
    noneHeld: 'the notice text only',
    noTor: 'No Terms of Reference held yet: the requirements below may be only part of them.',
    open: 'Open {name} in a new tab',
    openFailed: 'The document could not be opened. Try again in a moment.',
  },
  trace: {
    show: 'Show working',
    hide: 'Hide working',
    label: 'How the verdict was reached',
  },
  footer: {
    assessedAs: 'Assessed as {name}',
    coverage: 'Criteria with a definite answer: {share}',
    disclaimer:
      'This compares the criteria the tender states with what your organization declared. It is not a submission and does not replace reading the tender documents: the procuring entity decides who is eligible.',
  },
} as const;
