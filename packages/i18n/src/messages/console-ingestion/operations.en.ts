/** Pipeline operations: harvest and classification coverage and runs, the out-of-scope prune. */
export const ingestionOperationsEn = {
  operations: {
    title: 'Pipeline operations',
    description:
      'What the harvest and the classifier have reached, manual runs over either, and the out-of-scope prune.',
    back: 'Sync runs',
    harvest: {
      title: 'Document harvest',
      description:
        'The documents notices link to, over the whole mirrored corpus: how many are public, behind a sign-in wall, or scans without text.',
      unscheduled:
        'HARVEST_ENABLED is off: documents are discovered and fetched only by the manual runs below.',
      tiles: {
        registered: 'Registered',
        pending: '{count} not tried yet',
        reachable: 'Reachable rate',
        nothingTried: 'Nothing tried yet',
        reachableHint: '{fetched} of {attempted} tried produced text',
        accessDenied: 'Behind a wall',
        unreachable: 'Unreachable',
        scanned: 'Scans without text',
        scannedHint: 'A large number puts OCR on the critical path',
        noText: 'Stored, no text',
        rejected: 'Refused',
        averageChars: 'Average characters',
        none: 'None',
        dueNow: '{count} due for a fetch now',
        share: '{percent} of all',
      },
      failures: {
        title: 'Recent failures',
        empty: 'No attempt has failed.',
        lastAttempt: 'Last attempt',
        status: 'Status',
        document: 'Document',
        attempts: 'Attempts',
        nextAttempt: 'Next attempt',
        settled: 'Not retried',
        unopenedArchive: 'Archive (not opened)',
        error: 'Error',
        httpStatus: 'HTTP {status}',
      },
      run: {
        heading: 'Run the harvest',
        description:
          'Registering links is free; fetching asks each borrower server for its files, spaced per host.',
        mode: 'What to run',
        modes: {
          all: 'Discover, then fetch',
          discover: 'Discover links only',
          fetch: 'Fetch due documents only',
        },
        discoverLimit: 'Notices read',
        fetchLimit: 'Documents fetched',
        button: 'Run',
        confirmTitle: 'Run the harvest now?',
        confirmBody: {
          all: 'Links in open focus notices and project feeds are registered, then the documents due for an attempt are fetched.',
          discover:
            'Links in open focus notices and project feeds are registered; nothing is fetched.',
          fetch: 'The documents due for an attempt are fetched; no new links are read.',
        },
      },
    },
    classification: {
      title: 'Tender directions',
      description:
        'How many notices have a direction, in the focus feed and in the whole mirror. The rules never overwrite a manual, AI or agent label.',
      focus: 'Focus feed: open notices of the focus countries',
      archive: 'Whole mirror',
      modelOn:
        'A model key is set: unsure rule labels of the focus feed go to the model while AI_CLASSIFY_ENABLED is on.',
      modelOff: 'No model key is set: directions come from the rules only.',
      aiOff:
        'A model key is set, but AI_CLASSIFY_ENABLED is off: directions come from the rules only.',
      coverage: {
        notices: 'Notices',
        classified: 'With a direction',
        classifiedValue: '{count} ({percent})',
        unread: 'Never read',
        lowConfidence: 'Unsure rule labels',
        bySource: 'Set by: {source}',
      },
      run: {
        heading: 'Run the classifier',
        scope: 'Notices',
        scopes: {
          pending: 'Unread open notices',
          archive: 'Notices of the whole mirror without a direction',
          reclassify: 'Every rule label again',
          selected: 'Named notices',
        },
        scopeHint: {
          pending:
            'The scheduled batch: open notices the rules have not read. The model is asked only about the focus feed.',
          archive:
            'Notices of the whole mirror still without a direction, closed ones and awards included. The model is never asked about closed notices.',
          reclassify:
            'After a keyword change: the rules read every row they own again. Free: the model is never called.',
          selected:
            'Exactly the notices named below: by the rules and, in the focus feed, by the model.',
        },
        limit: 'Notices per batch',
        continue: 'Keep going in batches until none are left',
        rulesOnly: 'Rules only, never the model',
        noticeIds: 'Notice ids',
        noticeIdsPlaceholder: 'OP00312345, one per line',
        noticeIdsInvalid: 'Between 1 and 500 valid notice ids.',
        button: 'Run',
        confirmTitle: 'Run the classifier now?',
        confirmBody: {
          pending: 'The next batch of unread open notices is classified.',
          archive: 'Notices without a direction are classified in id order.',
          reclassify:
            'Rule labels are read again with the current keyword tables and replaced where the rules now decide differently.',
          selected: 'The named notices are classified again.',
        },
        confirmBodySelected:
          '{count, plural, one {# notice is} other {# notices are}} classified again.',
      },
    },
    prune: {
      title: 'Prune out-of-scope notices',
      description:
        'Deletes World Bank notices outside the focus group with their awards and links, then orphaned documents, projects and archive partitions. Refused unless ingestion is limited to the focus group.',
      dryRun: {
        heading: '1. Dry run',
        button: 'List what would go',
        confirmTitle: 'Run a prune dry run?',
        confirmBody:
          'Every stored World Bank notice is checked against the focus group. Nothing is deleted.',
      },
      apply: {
        heading: '2. Apply',
        ready: 'The dry run above lists what will be deleted.',
        needsDryRun:
          'Run a dry run first: only a finished one that found something can be applied.',
        keepBlobs: 'Keep the stored files of removed documents',
        button: 'Delete',
        confirmTitle: 'Delete the out-of-scope notices?',
        confirmBody:
          '{count} notices and everything that hangs on them are deleted for good; {files}. Run VACUUM ANALYZE afterwards to return the space.',
        filesKept: 'their stored files are kept',
        filesDeleted: 'their stored files are deleted when nothing else uses them',
      },
      report: {
        group: 'Focus group',
        scanned: 'Notices checked',
        outOfScope: 'Outside the group',
        countries: 'Countries',
        noCountries: 'None',
        removedNotices: 'Notices deleted',
        removedDocuments: 'Documents deleted',
        documentsValue: '{documents} rows, {blobs} files removed, {failures} files left behind',
        removedProjects: 'Projects deleted',
        removedPartitions: 'Partitions deleted',
        refused: {
          focus_ingestion_off:
            'Refused: ingestion is not limited to the focus group, so the next sync would restore what this deletes.',
          unknown_group:
            'Refused: the focus country group is unknown, and an empty group would delete everything.',
        },
      },
    },
  },
} as const;
