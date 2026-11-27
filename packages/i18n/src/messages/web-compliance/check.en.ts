/** The verdict side of the compliance page: status, gate, readiness, match, summary, requirement cards. */
export const complianceCheckEn = {
  status: {
    unrated: {
      title: 'No requirements read yet',
      body: 'Nothing has been extracted from this tender, so no verdict is given. Add the tender documents below and they will be read.',
    },
    blocked: {
      title: 'A mandatory requirement is not met',
      body: '{count, plural, one {# mandatory requirement rules this bid out as things stand.} other {# mandatory requirements rule this bid out as things stand.}}',
    },
    incomplete: {
      title: 'Eligibility not established yet',
      body: '{count, plural, one {# requirement still needs information from you.} other {# requirements still need information from you.}}',
    },
    eligible: {
      title: 'You meet every requirement we could read',
      body: 'Check the evidence of each requirement before you bid: only verified quotes are shown.',
    },
    counts: '{satisfied} met · {failed} not met · {unknown} not established · {total} in total',
    notCounted:
      'Not counted: {notApplicable} that do not apply to you · {awaitingReview} awaiting review',
    selfDeclared:
      '{count, plural, one {This result rests on # answer you gave yourself, not on your profile: you will have to stand behind it when you bid.} other {This result rests on # answers you gave yourself, not on your profile: you will have to stand behind them when you bid.}}',
    conflicts:
      '{count, plural, one {# of your answers contradicts your profile; the profile decides.} other {# of your answers contradict your profile; the profile decides.}}',
  },
  sections: {
    notice: 'From the notice',
    tor: 'From the terms of reference',
    noTor:
      'Compliance here covers only the EOI: the ToR is usually given to shortlisted firms, or the EOI alone is enough. You may ask the contact for it.',
    torFromForm:
      "The ToR was read from the bank's own notice page (its Terms of Reference tab); its content is shown under Scope of work.",
  },
  hardGate: {
    label: 'Mandatory requirements',
    pass: 'all met',
    fail: 'at least one not met',
    unknown: 'not established yet — a mandatory requirement is still open',
  },
  readiness: {
    title: 'Bid readiness',
    saving: 'Updating…',
    established: 'Established',
    reachable: 'Reachable',
    valueText: '{established} established, {reachable} reachable',
    legend: {
      earned: 'Met',
      open: 'Still open',
      lost: 'Already lost',
    },
    note: {
      blocked:
        'A mandatory requirement is not met, so the bid is ruled out however much else is established.',
      open: 'Answer the open requirements or complete your profile to close the gap.',
      settled: 'Every requirement has a verdict; nothing more can be gained by answering.',
    },
    byImportance: '{share} ({count, plural, one {# requirement} other {# requirements}})',
  },
  match: {
    title: 'Match score',
    coverage: 'Measured on {share} of the weight',
    lowCoverage: 'Tentative: most of the score could not be measured yet.',
    notMeasured: 'not measured',
    reasons: 'Why',
    detail: {
      contracts: 'Similar contracts: {count} (expected: {target})',
      years: 'Years of experience: {years} (expected: {target})',
      turnover: 'Turnover to contract value: {ratio}× (expected: {target}×)',
      currency: 'Your turnover is in {from}, the tender in {to}',
      country: 'Country: {country}',
      region: 'Region: {region}',
      category: 'Category: {category}',
    },
  },
  summary: {
    title: 'Tender summary',
    notReady: 'The summary is not ready ({state}).',
    scope: 'Scope of work',
    criteria: 'Evaluation criteria',
    noCriteria: 'The tender states no evaluation criteria we could read.',
    noWeight: 'no weight given',
    weight: '{weight}%',
    documents: 'Documents the bid must include',
    noDocuments: 'No required documents were read from the tender.',
    confidence: 'Extraction confidence: {share}',
    needsReview:
      'Low confidence: an operator will review this reading. Check it against the source before relying on it.',
  },
  evidence: {
    fromDocument: 'From a tender document',
    fromNotice: 'From the notice text',
    show: 'Show in source',
    showing: 'Shown in the source',
  },
  declare: {
    question: 'Your answer',
    yes: 'We meet it',
    no: 'We do not',
    unset: 'Not answered',
    saving: 'Saving…',
    decidedByAnswer: 'The verdict follows your answer.',
    settledByProfile: 'Settled from your profile; no answer is needed.',
    agrees: 'Your answer agrees with your profile.',
    conflict:
      'Your answer contradicts your profile, which shows “{verdict}”. The profile decides: correct it, or withdraw the answer.',
    withdraw: 'Withdraw answer',
  },
  missing: {
    lead: 'Add to your profile:',
    scalar: '{name}',
    scalarUnit: '{name} ({unit})',
    collection: 'Your {name}',
    recordField: '“{field}” on your {name}',
    evidenceScalar: 'A document proving “{name}”',
    evidenceRecords:
      '{count, plural, one {A contract or completion certificate for the matching record} other {Contracts or completion certificates for the # matching records}} in your {name}',
    entity: {
      contracts: 'projects',
      turnover: 'yearly turnover',
      registrations: 'registrations',
      staff: 'staff numbers',
      experts: 'key experts',
      certificates: 'certificates',
      equipment: 'equipment',
      conflict_sources: 'possible conflicts of interest',
    },
  },
  requirement: {
    mandatory: 'Mandatory',
    private: 'From your upload',
    engineVerdict: 'From your profile alone: {verdict}',
    selfDeclared: 'Your answer',
    conflict: 'Conflicts with profile',
    awaitingReview:
      'Awaiting an operator’s review: shown here, not counted in your verdict or score.',
    notApplicable: 'Not counted: {reason}.',
    scanConfirmed: 'From a scan: a second reading of the page gives the same text.',
    scanDiffers:
      'From a scan: a second reading of the page gives different words here. Check this passage against the scan before relying on it.',
    scanUnchecked: 'From a scan: not checked by a second reading of the page.',
  },
  requirements: {
    title: 'Requirements ({count})',
    saveFailed: 'Your answer was not saved: {reason}',
    excluded:
      'Left out: {notFound} whose quote was not found in the source, {valueMismatch} whose figures differ from their quote, {superseded} superseded, {rejected} rejected by review.',
  },
  empty: {
    title: 'No requirements to check',
    body: 'The check found no requirements in this tender’s notice or documents. If you hold its Terms of Reference, add it and it will be read too.',
  },
  analysis: {
    title: 'Check this tender’s compliance',
    body: 'The assistant reads the notice and its documents (the Terms of Reference, the bidding document) and lists every requirement with the sentence it came from. It takes a minute or two. A tender another company has already checked opens at once, at no cost.',
    action: 'Check compliance',
    quota: '{remaining} of {limit} new checks left today',
    runningTitle: 'Reading the tender…',
    runningBody:
      'The notice and its documents are being read. This usually takes one or two minutes; the page updates by itself.',
    failedTitle: 'The check did not finish',
    failedBody: 'Reading this tender failed. Try again; a repeat check is free.',
    retry: 'Try again',
    closed: 'This tender has closed or analysis is unavailable right now, so it cannot be checked.',
    quotaExhausted:
      'Today’s {limit} new checks are used up. Tenders already checked stay open; new ones can be checked tomorrow.',
  },
} as const;
