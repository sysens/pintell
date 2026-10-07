/** Evidence documents (M3 §2) and the profile save's field-level refusals. */
export const evidenceProfileEn = {
  evidence: {
    title: 'Evidence documents',
    lead: 'A fact counts as verified only when a document backs it: a contract, a completion certificate, a financial statement. Without one it stays “claimed”, and a claimed fact never meets a criterion.',
    empty:
      'No documents yet. Upload the contracts, certificates and statements your profile relies on.',
    readOnly: 'Only an administrator of your organization can upload or delete documents.',
    add: 'Upload a document',
    form: {
      type: 'Document type',
      typePlaceholder: 'Choose a type',
      label: 'Label (optional)',
      labelPlaceholder: 'For example: contract No. 15/2023, completion certificate',
      issuedOn: 'Date issued (optional)',
      file: 'File',
      fileHint: 'PDF, JPEG, PNG or DOCX, up to {max} MB.',
      submit: 'Upload',
      cancel: 'Cancel',
    },
    progress: {
      preparing: 'Preparing the upload…',
      uploading: 'Uploading… {percent}%',
      completing: 'Checking the upload…',
    },
    status: { awaiting_upload: 'Upload not finished', stored: 'Stored' },
    uploaded: 'The document was uploaded.',
    issued: 'Issued {date}',
    download: 'Download {name}',
    remove: 'Delete {name}',
    removeTitle: 'Delete this document?',
    removeBody:
      'It is unlinked from every fact that cites it, and those facts count as claimed again until another document backs them.',
    removeConfirm: 'Delete',
    removed: 'The document was deleted.',
    problem: {
      type: 'Choose the type of the document.',
      file: 'Choose a file.',
      empty: 'The file is empty.',
      too_large: 'The file is larger than {max} MB.',
      unsupported_type: 'Use a PDF, JPEG, PNG or DOCX file.',
      transfer: 'The file could not be sent to storage. Try again.',
    },
    picker: {
      none: 'No stored documents yet: upload one under “Evidence documents”.',
      missing: 'A document that is no longer stored',
      count:
        '{count, plural, =0 {No document attached} one {# document attached} other {# documents attached}}',
    },
    verified: 'Verified: a document backs it',
    claimed: 'Claimed: no document yet',
  },
  saveIssues: {
    title: 'The profile was not saved. Correct these fields and save again:',
    record: '{collection}, record {number}: {field}',
    evidenceOf: '{field} (evidence documents)',
  },
} as const;
