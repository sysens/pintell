import { recordsEn } from './records.en.js';

/** Filters and tables the content screens (explorer, documents, notices) share. */
export const layoutContentEn = {
  content: {
    explorer: {
      scope: 'Scope',
      focus: 'Open in the focus region',
    },
    project: {
      documentsTitle: 'Documents',
      documentsDescription:
        'Every document a notice of this project links, stored once each, with what was read from it.',
      openDocuments: 'Open in Documents',
      noDocuments: 'No notice of this project links a document.',
    },
    documents: {
      project: 'Project id',
      projectPlaceholder: 'P123456',
      projectInvalid: 'This is not a project id.',
      textLayer: 'Text layer',
      textLayerValue: {
        with: 'Has a text layer',
        without: 'Scan without text',
      },
    },
    notices: {
      noticeType: 'Notice type',
      method: 'Procurement method',
    },
    ...recordsEn,
  },
} as const;
