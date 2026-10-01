import type { TenderListItem, TenderStage } from '@pintell/contracts';

import { EMPTY_TENDER_QUERY, type TenderQuery } from './filters';

export type TimelineStepKey = 'published' | 'clarification' | 'deadline' | 'award';

export interface TimelineStep {
  key: TimelineStepKey;
  /** Calendar date (`YYYY-MM-DD`), or null when the notice published none. */
  date: string | null;
  done: boolean;
}

export interface TenderTimelineView {
  steps: TimelineStep[];
  /** How many leading steps are done: the ReUI Timeline's active step. */
  completed: number;
}

export interface TimelineInput {
  stage: TenderStage;
  publishedOn: string | null;
  /** The last day for questions, when the bank's form states one; members only. */
  clarificationDate: string | null;
  deadlineDate: string | null;
  /** Award date from a parsed contract award notice; members only. */
  awardDate: string | null;
  /** Today's calendar date, which a clarification deadline is measured against. */
  today: string;
}

/**
 * Published → questions deadline → submission deadline → award, from what the
 * notice states. The stage is the truth for what is done: a deadline counts
 * as passed once bidding is closed, an award once the notice is an award; the
 * questions deadline passes on its date. Information notices have no award
 * step; a timeline with a single dated step says nothing and is left out.
 */
export function tenderTimeline(input: TimelineInput): TenderTimelineView | null {
  const closed = input.stage === 'closed' || input.stage === 'awarded';
  const awarded = input.stage === 'awarded' || input.awardDate !== null;
  const steps: TimelineStep[] = [{ key: 'published', date: input.publishedOn, done: true }];
  if (input.clarificationDate !== null) {
    steps.push({
      key: 'clarification',
      date: input.clarificationDate,
      done: closed || awarded || input.clarificationDate < input.today,
    });
  }
  if (input.stage !== 'information' || input.deadlineDate !== null) {
    steps.push({ key: 'deadline', date: input.deadlineDate, done: closed || awarded });
  }
  if (input.stage !== 'information') {
    steps.push({ key: 'award', date: input.awardDate, done: awarded });
  }
  const dated = steps.filter((step) => step.date !== null).length;
  if (steps.length < 2 || dated === 0) {
    return null;
  }
  const firstOpen = steps.findIndex((step) => !step.done);
  return { steps, completed: firstOpen === -1 ? steps.length : firstOpen };
}

/** Open tenders in the same country and sector across the whole archive: "more like this". */
export function similarTendersQuery(
  tender: Pick<TenderListItem, 'countries' | 'category'>,
): TenderQuery {
  const [country] = tender.countries;
  return {
    ...EMPTY_TENDER_QUERY,
    focus: false,
    stage: ['open'],
    country: country === undefined ? [] : [country],
    category: tender.category === 'unknown' ? [] : [tender.category],
  };
}
