/** The risk radar status screen (`/compliance/radar`). */
export const pipelineRadarEn = {
  radar: {
    title: 'Risk radar',
    description:
      'Whether the tender risk radar is running: the daily sweep, how many results are current, the ISRs it could not read and the age of the lists it screens bidders and projects against.',
    checkedAt: 'Checked {time}',
    unknown: '—',
    tiles: {
      lastSweep: 'Last sweep',
      noSweep: 'None logged',
      sanctions: 'Debarment list',
      noList: 'No list held',
      daysLeft:
        '{days, plural, one {# day of sanction checks left} other {# days of sanction checks left}}',
      lastDay: 'Last day of sanction checks',
      stopped: 'Sanction checks stopped on {date}',
      panel: 'Inspection Panel register',
      noPanel: 'Not fetched',
      cases: '{count, plural, one {# case} other {# cases}}',
      alerts: 'Radar alerts, last {days} days',
      alertsHint:
        '{tenders, plural, one {# tender} other {# tenders}}, {organizations, plural, one {# organization} other {# organizations}}',
    },
    state: {
      ran: 'Ran',
      waiting: 'Due, not started yet',
      missed: 'Missed',
      never: 'Never logged',
    },
    alerts: {
      missedTitle: 'The daily sweep did not run',
      missedBody:
        'It was due {due} and no run was logged. Check that the worker is up and the enrich queue is moving, and that RADAR_ENABLED is on.',
      neverTitle: 'No sweep has been logged yet',
      neverBody:
        'Each sweep is logged from this release on. The next one is due daily at {time} UTC.',
      noListTitle: 'No debarment list is held',
      noListBody:
        'Sanction checks report the list as missing, so no bidder is screened until it is fetched.',
      staleListTitle: 'Sanction checks have stopped',
      staleListBody:
        'The debarment list was last confirmed {date}, more than {days} days ago, so bidders are no longer screened. Check the mirror and the weekly sanctions refresh.',
      soonListTitle:
        '{days, plural, =0 {Sanction checks stop tomorrow} one {Sanction checks stop in # day} other {Sanction checks stop in # days}}',
      soonListBody:
        'The debarment list was last confirmed {date}. Unless it is confirmed again, checks stop on {stopsOn}.',
      panelTitle: 'The Inspection Panel register is out of date',
      panelBody:
        'The weekly refresh has not replaced it for more than {days} days, so new Panel cases are not seen. The daily sweep retries it first.',
      failedTitle:
        '{count, plural, one {# project radar failed} other {# project radars failed}} since the last sweep',
      failedBody:
        'The reasons are listed under the sweep. The next sweep runs every project again.',
      outdatedTitle:
        '{count, plural, one {# result is} other {# results are}} under older rules or not computed',
      outdatedBody:
        'Tender and project pages show them as pending until a run computes them under rules v{version}.',
    },
    sweep: {
      title: 'Daily sweep',
      description: 'Every World Bank project with a live notice, daily at {time} UTC.',
      state: 'State',
      lastRun: 'Last run',
      due: 'Last due',
      queued: 'Projects it queued',
      projects: 'Projects to visit now',
      behind: 'Not recomputed since it began',
      behindHint: 'still queued or failed',
      failed: 'Failed project runs since it began',
      failedCapped: 'at least {count}',
      queueUnreadable: 'Queue not readable',
      panelRefreshed: 'Refreshed the Panel register first',
      yes: 'Yes',
      no: 'No',
      failuresTitle: 'Failed project runs',
      failuresCaption: 'Project radar runs that failed since the last sweep began, newest first',
      project: 'Project',
      reason: 'Reason',
      failedAt: 'Failed',
      noFailures: 'No project run failed since the last sweep began.',
    },
    coverage: {
      title: 'Stored results',
      description: 'Live World Bank notices and the projects they name, against rules v{version}.',
      caption: 'Radar results by what they cover',
      kind: 'Covers',
      notices: 'Notices',
      projects: 'Projects',
      total: 'Total',
      current: 'Current rules',
      outdated: 'Older rules',
      missing: 'Never computed',
    },
    lists: {
      title: 'Lists the radar screens against',
      sanctions: 'Debarment list last confirmed',
      listings: 'Listings',
      stopsOn: 'Sanction checks stop on',
      panel: 'Inspection Panel register fetched',
      cases: 'Panel cases',
      none: 'None held',
    },
    isr: {
      title: 'ISR reports',
      description:
        'The project reports the radar reads ratings, disbursement and dates from. A failed fetch is retried after a week.',
      parsed: 'Read',
      failed: 'Could not fetch',
      notIsr: 'Not readable as an ISR',
      caption: 'ISRs the radar could not use, newest first',
      project: 'Project',
      document: 'Document',
      status: 'Problem',
      error: 'Detail',
      fetchedAt: 'Tried',
      empty: 'Every ISR fetched so far was read.',
    },
  },
} as const;
