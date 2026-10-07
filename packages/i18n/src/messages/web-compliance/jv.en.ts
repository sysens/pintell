import type { JvOutcome, JvScenario } from '@pintell/contracts';

/** The three readings of a joint venture (M3 §4.5), as the scenario columns name them. */
const scenarioEn = {
  alone: 'Your firm alone',
  combined: 'With the partner, combined',
  each_member: 'With the partner, each member',
} as const satisfies Readonly<Record<JvScenario, string>>;

const scenarioLeadEn = {
  alone: 'Your own profile, as the decision card reads it.',
  combined: 'If the tender adds the members’ experience and finances together.',
  each_member: 'If every member must meet each threshold on its own.',
} as const satisfies Readonly<Record<JvScenario, string>>;

/** What the tender's own rules make of the three readings. */
const outcomeEn = {
  applies:
    'The tender states how a joint venture is evaluated, so the highlighted reading applies.',
  pending_clarification:
    'The tender allows a joint venture but does not say whether the thresholds apply to each member or to the members combined. Ask the client before the deadline; a request is drafted below.',
  not_allowed:
    'The tender does not allow joint ventures: your firm must qualify alone, whatever the partner brings.',
} as const satisfies Readonly<Record<JvOutcome, string>>;

/**
 * The AI similarity check (M3 §4.3) and the JV simulation (M3 §4.5) of the
 * compliance page. Neither ever counts against the firm: a "not similar"
 * answer leaves a criterion open, and a simulation only reads the tender.
 */
export const complianceJvEn = {
  similarity: {
    title: 'Similar work',
    lead: '{count, plural, one {# criterion is} other {# criteria are}} open only because someone has to judge whether your projects are the similar work the tender asks for.',
    how: 'The AI compares each criterion with your profile’s own projects and names the project it relied on. A “not similar” answer is never held against your firm: the criterion simply stays open for you to judge.',
    action: 'Check similar work with AI',
    pending: 'Asking…',
    queued:
      'Checking {count, plural, one {# criterion} other {# criteria}}… The answers appear within a minute; this page refreshes itself.',
    nothingToJudge:
      'Nothing new to check: every project that could count has already been judged for these criteria.',
    limitReached: 'Today’s AI similarity checks are used up. Try again tomorrow.',
    remaining:
      '{remaining, plural, =0 {No criteria left} one {# criterion left} other {# criteria left}} for the AI check today.',
  },
  jv: {
    title: 'Bid with a partner',
    lead: 'The tender read three ways with one of the partners on your profile: alone, with the members’ experience combined, and with each member measured separately.',
    partner: 'Partner',
    run: 'Run the simulation',
    running: 'Simulating…',
    scenario: scenarioEn,
    scenarioLead: scenarioLeadEn,
    applies: 'Applies',
    notAllowed: 'Not allowed',
    minimum: 'Minimum criteria',
    gateCriteria: 'Gate criteria',
    met: '{satisfied} of {total} met',
    breakdown: '{failed} not met · {unknown} open',
    noneRead: 'none read',
    outcome: outcomeEn,
    differences: 'Criteria that change with the reading ({count})',
    noDifferences: 'Every criterion comes out the same in all three readings.',
    criterion: 'Criterion',
    unnamed: 'A criterion not shown on this page',
    letter: {
      title: 'Clarification request',
      lead: 'Ready to copy into an email to the client’s contact. Read it through and add your firm’s details before sending.',
      subject: 'Request for clarification: {title}',
      reference: 'Reference: {reference}',
      body: 'Dear Sir or Madam,\n\nWe are considering expressing interest in the assignment above as a joint venture with a partner firm. The notice allows joint ventures but does not state how the qualification criteria are applied to one.\n\nCould you please confirm whether the qualification thresholds (for example the minimum annual turnover and the number and value of similar assignments) must be met by each member of the joint venture separately, or by the members combined?\n\nThank you in advance for your answer.\n\nYours faithfully,',
      copy: 'Copy the letter',
      copied: 'The letter was copied.',
      copyFailed: 'The letter could not be copied; select the text and copy it yourself.',
    },
    disclaimer:
      'A simulation, not an agreement: the partner’s facts are what you entered on your profile, and the tender’s own rules decide how a joint venture is evaluated.',
  },
} as const;
