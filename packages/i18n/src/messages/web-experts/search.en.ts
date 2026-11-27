/** The expert search of apps/web: a tender document of the organization's own, read for the experts it asks for. */
export const expertSearchEn = {
  search: {
    title: 'Find experts for a tender',
    lead: 'Upload a Request for Expressions of Interest, a Request for Proposals or Terms of Reference. Pintell reads the positions the document asks for and finds the experts in the directory who fit each one.',
    entry: 'Find experts for a tender document',
    profileTitle: 'Experts for your tender',
    profileLead:
      'Upload the tender document you are preparing a proposal for and see which experts of the directory fit the positions it asks for.',
    profileAll: 'All your searches',
    upload: {
      title: 'Upload a tender document',
      file: 'Tender document',
      hint: 'PDF, Word (.docx) or plain text, up to {max} MB. The document stays private to your organization.',
      submit: 'Upload and find experts',
      preparing: 'Preparing the upload…',
      uploading: 'Uploading… {percent}%',
      completing: 'Checking the file…',
      opening: 'Opening the search…',
      problem: {
        missing: 'Choose a file first.',
        empty: 'The file is empty.',
        too_large: 'The file is larger than {max} MB.',
        unsupported_type: 'Only PDF, Word (.docx) and plain text files can be read.',
        transfer: 'The file could not be sent. Check the connection and try again.',
      },
    },
    list: {
      title: 'Your searches',
      empty: 'No documents uploaded yet.',
      positions: '{count, plural, one {# position} other {# positions}}',
      uploaded: 'Uploaded {date}',
    },
    state: {
      uploading: 'Waiting for the file',
      processing: 'Extracting the text',
      reading: 'Reading the positions',
      ready: 'Ready',
      failed: 'Failed',
    },
    progress: {
      title: 'Reading the document',
      uploading:
        'The file has not arrived yet. If you closed the page during the upload, upload the document again.',
      processing: 'The text is being extracted from the file.',
      reading:
        'The positions are being read. A long Request for Proposals takes two to three minutes.',
      refresh: 'This page updates by itself.',
    },
    failure: {
      title: 'The document could not be read',
      unsupported_document:
        'No text could be read from this file. A scanned PDF has no text layer: upload a searchable PDF or a Word file.',
      document_rejected: 'The stored file was not the one that was declared. Upload it again.',
      document_too_large: 'The file is too large.',
      upload_incomplete: 'The upload did not finish. Upload the document again.',
      quota_exhausted:
        'Reading this document needs more than what is left of your organization’s monthly allowance. The allowance resets at the start of next month; a shorter document, such as the Terms of Reference alone, needs less.',
      service_unavailable:
        'The reading service is unavailable right now. Upload the document again later.',
      other: 'Something went wrong while reading the document. Upload it again.',
      again: 'Upload another document',
    },
    result: {
      back: 'All searches',
      summary: '{count, plural, one {# position found} other {# positions found}}',
      withheld:
        '{count, plural, one {# position was left out because its wording could not be found in the document.} other {# positions were left out because their wording could not be found in the document.}}',
      none: 'No positions were found in this document',
      noneBody:
        'The document may not list the experts it needs: a Request for Expressions of Interest often does not. Upload the Terms of Reference or the Request for Proposals.',
      disclaimer:
        'Suggestions from the directory, ranked by what each profile shows. A fact a profile does not state is never counted against the expert.',
      transcribed:
        'This document is a scan. AI transcribed its pages, and every quote below was checked against that transcription, not against a text layer of the file. Compare the figures that matter with the scan itself.',
      transcribedIncomplete:
        'Some pages of the scan could not be transcribed. Positions stated on those pages are not shown.',
    },
    position: {
      key: 'Key expert',
      nonKey: 'Non-key',
      leader: 'Team leader',
      international: 'International',
      national: 'National',
      points: '{points} pts',
      personMonths: '{months} person-months',
      count: '× {count}',
      requirements: 'What the document asks',
      experience: 'Experience',
      generalYears: '{years, plural, one {# year in total} other {# years in total}}',
      specificYears:
        '{years, plural, one {# year in the specific field} other {# years in the specific field}}',
      similar: '{count, plural, one {# similar assignment} other {# similar assignments}}',
      similarEach:
        '{count, plural, one {# similar assignment} other {# similar assignments}} of at least {years, plural, one {# year} other {# years}} each',
      education: 'Education',
      specificExperience: 'Specific experience',
      languages: 'Languages',
      qualifications: 'Qualifications',
      quote: 'Source text',
      scanConfirmed: 'A second reading of the scan gives the same text.',
      scanDiffers:
        'A second reading of the scan gives different words here. Check this passage against the scan before relying on it.',
      scanUnchecked: 'Not checked by a second reading of the scan.',
      matches: 'Best-fitting experts',
      seat: 'Searched in the category “{seat}”',
      candidates: '{count, plural, one {# expert considered} other {# experts considered}}',
      browse: 'Browse the category',
      noSeat: 'The directory has no category for this position yet, so no experts are suggested.',
      noMatches: 'The directory has no experts in this category yet.',
    },
    evidence: {
      how: 'A model reads each profile shown here and quotes what it says of every requirement of the position. The check uses your organization’s AI allowance.',
      start: 'Check {count, plural, one {# profile} other {# profiles}} with AI',
      running: 'Reading the profiles…',
      nothingToCheck: 'Every candidate shown here was already checked.',
      limitReached: 'Today’s allowance of AI checks is used up. Try again tomorrow.',
      allChecked: 'Every candidate shown here was checked with AI.',
      failed: {
        quota: 'The organization’s monthly AI allowance is used up: the profiles were not read.',
        other: 'The profiles could not be read. Try again later.',
      },
      score: 'AI {score}%',
      scoreHint:
        'From what a model found in the profile, quoted from it, by the same weights as the fit.',
      details: 'What the AI found in the profile',
      requirement: {
        role: 'Role',
        specific: 'Experience in the specialty',
        similar: 'Similar assignments',
        experience: 'Experience overall',
        education: 'Education',
        languages: 'Languages and region',
        qualifications: 'Qualifications',
      },
      outcome: {
        met: 'meets',
        partial: 'in part',
        unmet: 'does not meet',
        unknown: 'not stated',
      },
    },
    match: {
      score: 'Fit {score}%',
      unconfirmed: 'By category only',
      unconfirmedHint: 'The profile states nothing this position can be checked against.',
      gapHint: 'The profile shows less than the position requires: the fit is held at 59% at most.',
      coverage: 'The profile speaks to {percent}% of what the position asks.',
      factor: {
        seat: 'Category',
        title: 'Role',
        specific: 'In the specialty',
        similar: 'Similar assignments',
        experience: 'Experience',
        education: 'Degree',
        field: 'Field of study',
        languages: 'Languages',
        region: 'Countries worked in',
      },
      preferred: '{factor} (preferred)',
      outcome: {
        met: '{factor}: meets',
        partial: '{factor}: in part',
        unmet: '{factor}: does not meet',
        unknown: '{factor}: not stated',
      },
      measure: {
        years: '{factor}: {held, plural, one {# year} other {# years}} of {asked} asked',
        count: '{factor}: {held} of {asked} asked',
      },
      years: '{count, plural, one {# year} other {# years}}',
    },
  },
} as const;
