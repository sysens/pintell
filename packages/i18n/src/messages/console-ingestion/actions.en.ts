/** Manual pipeline runs and the queued-job status line they share. */
export const ingestionActionsEn = {
  actions: {
    title: 'Manual runs',
    description:
      'Queue a job now instead of waiting for the schedule. The API records who started it.',
    sync: {
      heading: 'Sync a source',
      description:
        'Every field is optional: empty means the value the schedule uses. A narrowed run does not replace the periodic one.',
      source: 'Source',
      pages: 'Pages',
      pagesHintAdb: 'At most {max} for ADB.',
      default: 'Default',
      country: 'Country',
      countryPlaceholder: 'Uzbekistan',
      methodCode: 'Method code',
      methodCodePlaceholder: 'QCBS',
      rows: 'Rows per page',
      narrowHint:
        'Country and method code narrow a World Bank run, spelled as the World Bank spells them; empty reads every focus country.',
      refreshProfiles: 'Re-read every open profile page (after a change to how profiles are read)',
      invalidCount: 'Enter a whole number within the job’s limit.',
      invalidText: 'Enter at most 100 characters.',
      invalidMethod: 'Letters, digits, hyphens and underscores only, at most 20.',
      invalidRows: 'Between 1 and 500 rows.',
      button: 'Sync {source}',
      confirmTitle: 'Sync {source} now?',
      confirmBody:
        'A listing walk for {source} is queued. It reads upstream pages and updates the stored notices.',
      confirmBodyNarrowed: 'A {source} sync narrowed to {filters} is queued.',
      confirmBodyRefresh:
        'A {source} listing walk is queued that re-reads every open profile page: one request per open notice.',
    },
    backfill: {
      heading: 'Archive backfill',
      description: 'The next pending partitions, or one partition by its key.',
      partitionKey: 'Partition key',
      partitionKeyPlaceholder: 'country:Uzbekistan',
      partitionKeyInvalid: 'At most 200 characters.',
      pages: 'Pages',
      button: 'Run the next partitions',
      buttonPartition: 'Run this partition',
      confirmTitle: 'Run the archive backfill now?',
      confirmBody: 'The next pending World Bank archive partitions are walked.',
      confirmBodyPartition: 'Partition “{partition}” is walked from its current offset.',
    },
    enrich: {
      heading: 'Enrichment',
      button: 'Run selected steps',
      steps: 'Steps',
      limit: 'Rows per step',
      limitHint: 'Each step keeps its own cap; empty means the schedule’s batch size.',
      confirmTitle: 'Run {count, plural, one {# enrichment step} other {# enrichment steps}}?',
      confirmBody:
        'Queued: {steps}. Website and team-lead lookups call paid search and model APIs.',
      noneSelected: 'Select at least one step.',
    },
    extract: {
      heading: 'Requirement extraction',
      button: 'Extract open notices',
      limit: 'Notices',
      limitInvalid: 'Between 1 and {max}.',
      confirmTitle: 'Queue requirement extraction?',
      confirmBody: 'The next batch of open notices is read with the configured layers.',
      force: 'Also re-read notices already read',
      confirmBodyForce:
        'The next batch of open notices is read again, including notices already read at this depth. Model calls are paid.',
    },
  },
  job: {
    loading: 'Job {id} queued…',
    label: 'Job {id}',
    state: {
      waiting: 'Waiting',
      delayed: 'Delayed',
      active: 'Running',
      completed: 'Done',
      failed: 'Failed',
      missing: 'Gone',
    },
    missing: 'The queue no longer holds this job: finished jobs are kept for a day.',
  },
} as const;
