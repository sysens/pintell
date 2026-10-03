/** The working side of the compliance page: documents and uploads, the source pane and the side panels. */
export const compliancePanelsEn = {
  upload: {
    preparing: 'Preparing the upload…',
    uploading: 'Uploading: {share}',
    completing: 'Upload finished, handing it over…',
    processing: 'Processing: {stage}',
    done: 'Processed.',
    doneFound:
      '{count, plural, one {Processed: # requirement found.} other {Processed: # requirements found.}}',
    noText: {
      scan: 'Processed, but the file has no text layer (a scan), so nothing could be read from it.',
      archive: 'Processed, but the archive could not be opened, so nothing could be read from it.',
      unreadable:
        'Processed, but no readable text came out of the file, so nothing could be read from it.',
    },
    failed: 'Not processed: {reason}',
    processingFailed: 'the document could not be read',
    transferFailed: 'the file could not be sent to storage. Check your connection and try again.',
    cancel: 'Cancel the upload of {name}',
    dismiss: 'Hide {name}',
    progressLabel: 'Upload progress of {name}',
    problem: {
      empty: 'the file is empty',
      too_large: 'the file is larger than 60 MB',
      unsupported_type:
        'only PDF, Word (DOCX), Excel (XLSX), HTML and plain-text files can be read',
    },
  },
  documents: {
    open: 'Open',
    title: 'Tender documents',
    lead: 'The requirements of most tenders are in a document the notice names but does not link. Add it here and it will be read.',
    leadPartial:
      'Readable documents are held. Add any others you have: an addendum or a clarification can change the requirements.',
    held: 'Held',
    complete: 'This document is already held.',
    drop: 'Drop a file here or',
    choose: 'choose a file',
    chooseFor: 'Choose a file for: {slot}',
    pasteLink: 'Paste a link instead',
    urlLabel: 'Link to the document (a shared folder or the borrower’s portal)',
    urlPlaceholder: 'https://…',
    urlSubmit: 'Add',
    urlInvalid: 'Enter a full web address starting with http:// or https://',
    chars: '{chars} characters of text',
    requestContact: 'Who to ask for the documents',
    privacy:
      'Documents you add are private to your organization: no other vendor sees them or what is read from them.',
    slot: {
      tor: {
        title: 'Terms of Reference',
        hint: 'The ToR describes the assignment and usually the qualification criteria.',
      },
      bidding: {
        title: 'Bidding document',
        hint: 'The request for bids or proposals, with its evaluation section.',
      },
      other: {
        title: 'Other documents',
        hint: 'Addenda, clarifications, annexes — anything else the borrower sent.',
      },
    },
  },
  source: {
    title: 'Tender source',
    open: 'Open the source',
    hide: 'Hide the source',
    close: 'Close the source',
    resize: 'Resize the source pane',
    document: 'Document',
    best: 'The source the requirements were read from',
    page: 'Page {page}',
    loadingPdf: 'Opening the document…',
    pdfFailed:
      'The document could not be opened here. The requirements and their quotes on the left remain valid.',
    notLocated:
      'This quote could not be located in this source. It was verified when it was read; open another document to find it.',
    pdfUnavailable: {
      not_a_pdf: 'This document is not a PDF, so it is shown as text.',
      no_text_layer: 'This PDF has no text layer, so its text is shown instead of the pages.',
      not_indexed: 'The page layout of this PDF is not indexed yet, so it is shown as text.',
    },
  },
  experts: {
    withheld:
      '{count, plural, one {# position withheld: its quote was not found in the source.} other {# positions withheld: their quotes were not found in the source.}}',
    title: 'Key expert positions',
    lead: 'Positions the tender names, each with its quote, and people in the expert directory who might fill them. Candidates are suggestions, not claims about the tender.',
    none: 'The tender names no key expert positions we could read.',
    notReady: 'Expert positions are not read yet ({state}).',
    count: '{count, plural, one {# position} other {# positions}}',
    mandatory: 'Mandatory',
    noRole: 'No directory role matches this position, so nobody is suggested.',
    noCandidates: 'Nobody in the directory has this role yet.',
    candidates:
      '{total, plural, one {# expert in the directory} other {# experts in the directory}}',
    viewAll: 'See all {total} in the directory',
  },
  similar: {
    noWinner: 'Winner not named',
    alsoBid: 'Also in the running:',
    openPassage: 'Open this sentence in the award notice it came from',
    openUpstream: 'Award notice at the bank',
    lead: 'Contracts already awarded for comparable work, closest first. Context for the decision to bid; it says nothing about this tender.',
    note: 'Ranked by how close the matched sentence is to this tender; the figure compares rows of this list only and is not a prediction.',
    title: 'Similar awards',
    viewAll: 'View all',
    none: 'No comparable awards were found.',
    similarity: '{share} similar',
    similarityHint: 'Similarity is comparable only within this list.',
    winner: 'Awarded to',
    passage: 'Matched on',
  },
  partners: {
    title: 'Joint-venture partners',
    lead: 'Companies that won work in the same sector or country, with the awards that justify each suggestion.',
    viewAll: 'View all',
    none: 'No partner suggestions for this tender yet.',
    categoryWins: '{count, plural, one {# win in this sector} other {# wins in this sector}}',
    countryWins: '{count, plural, one {# win in this country} other {# wins in this country}}',
    totalWins: '{count, plural, one {# award in total} other {# awards in total}}',
    evidence:
      '{count, plural, one {The award behind this suggestion} other {The # awards behind this suggestion}}',
    withPartners: 'with {partners}',
  },
  torLetter: {
    open: 'Request the ToR',
    title: 'Letter requesting the Terms of Reference',
    pageLead:
      'Draft a letter to the contact named in the notice asking for the Terms of Reference. You review it and send it yourself.',
    disclaimer:
      'The facts in the letter come only from the notice. Check the recipient and every detail before you send it.',
    language: 'Language of the letter',
    notes: 'Anything the letter should mention (optional)',
    notesPlaceholder:
      'For example: we are a registered consulting firm with experience in the sector.',
    generate: 'Draft the letter',
    regenerate: 'Draft again',
    drafting: 'Writing the letter…',
    download: 'Download (.txt)',
    to: 'To',
    subject: 'Subject',
  },
} as const;
