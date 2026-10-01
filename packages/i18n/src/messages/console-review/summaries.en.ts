/** The scope-summary review queue (`/review/summaries`) and one reading under review. */
export const summariesEn = {
  summaries: {
    list: {
      title: 'Summary review',
      description:
        'Readings below the 70% confidence threshold — the scope summary, evaluation criteria and required documents of a tender — wait here, oldest first. Until you decide, vendors see them marked “needs review”; a rejected summary is not shown.',
      requirementQueue: 'Requirement review queue',
      caption: 'Scope summaries',
      status: 'Review',
      search: 'Search',
      searchPlaceholder: 'Notice id or title',
      notice: 'Tender',
      confidence: 'Confidence',
      noConfidence: 'Not given',
      rows: 'Read beside it',
      rowsValue:
        '{criteria, plural, one {# criterion} other {# criteria}}, {documents, plural, one {# document} other {# documents}}',
      updated: 'Read',
      queueEmpty: 'No summary is waiting for review.',
      empty: 'No summary matches these filters.',
    },
    detail: {
      back: 'Summary review',
      description:
        'Correct what the reading got wrong and approve it, approve it as read, or reject it. Quotes are the source’s own words and cannot be edited.',
      note: 'Review note: {note}',
      confidence: 'Confidence',
      openNotice: 'Open the notice',
    },
    editor: {
      scopeTitle: 'Scope of work',
      scopeDescription:
        'The same summary in each language, written natively. Vendors read the one in their interface language.',
      language: {
        en: 'English',
        uz: 'Uzbek',
        ru: 'Russian',
      },
      criteriaTitle: '{count, plural, one {# evaluation criterion} other {# evaluation criteria}}',
      criterion: 'Criterion',
      weight: 'Weight, %',
      noCriteria: 'No evaluation criterion was read.',
      documentsTitle: '{count, plural, one {# required document} other {# required documents}}',
      document: 'Document to submit',
      noDocuments: 'No required document was read.',
    },
    decision: {
      approve: 'Approve',
      approveCorrected: 'Approve with corrections',
      approveTitle: 'Approve this reading as read?',
      approveBody: 'Vendors stop seeing “needs review” on it.',
      approveCorrectedTitle: 'Save your corrections and approve?',
      approveCorrectedBody:
        'Vendors see the corrected wording at once, without “needs review”. The audit log keeps what the reading said before.',
      reject: 'Reject',
      rejectTitle: 'Reject this reading?',
      rejectBody:
        'The scope summary is no longer shown to vendors until the tender is read again. Say what is wrong with it.',
      note: 'What is wrong with the reading',
      problem: {
        emptySummary: 'Write the summary in all three languages before approving a correction.',
        emptyRow: 'A criterion or document cannot be left empty.',
        badWeight: 'A weight is a number from 0 to 100, or empty.',
      },
      approved: 'The reading is approved.',
      corrected: 'Your corrections are saved and the reading is approved.',
      rejected: 'The reading is rejected.',
    },
  },
} as const;
