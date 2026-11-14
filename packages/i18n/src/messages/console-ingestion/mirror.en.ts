/** The IFI Aggregator mirror's status card on the sync runs screen (docs/MIRROR.md). */
export const ingestionMirrorEn = {
  mirror: {
    title: 'IFI Aggregator mirror',
    description:
      'The change feed that takes over from the bank syncs: where Pintell stands in it and, in shadow mode, where the feed and the stored rows disagree.',
    mode: {
      label: 'Mode',
      off: 'Off',
      shadow: 'Shadow: compared, not written',
      write: 'Write: applied to the tables',
    },
    seq: {
      label: 'Applied sequence',
      none: 'None yet',
      announced: 'Last announced: {seq}',
    },
    lag: {
      label: 'Lag, at most',
      none: 'Not caught up yet',
      hint: 'Everything older than this is applied',
    },
    lastRun: {
      label: 'Last pull',
      none: 'No pull yet',
      caught_up: 'Caught up',
      partial: 'Stopped by its time budget',
      failed: 'Failed',
      detail: '{events} events, {applied} applied, {compared} compared',
      error: 'Why: {error}',
    },
    seeding: 'Re-seeding from the lists ({phase}) since {since}, started {started}.',
    seedingAll: 'Re-seeding every list ({phase}), started {started}.',
    discrepancies: {
      title: 'Open differences',
      none: 'The feed and the stored rows agree on everything compared.',
      total: '{count} open',
      field: '{entity} · {field}',
      sample: '{entity} {id} · {field}: {local} → {feed}',
      empty: '(none)',
    },
  },
} as const;
