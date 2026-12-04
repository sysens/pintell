import type {
  RadarBasis,
  RadarEvidence,
  RadarFinding,
  RadarResult,
  RadarRule,
  RadarSeverity,
  TenderRadarResponse,
} from '@pintell/contracts';

import { factsText, plainWords } from './radar-facts.js';
import type { ChatRecord } from './sources.js';

/**
 * The tender's risk radar as a citable record (docs/RADAR.md): what each check
 * found, with its facts, its quoted source texts and their links, copied from
 * the stored results — so an answer can cite a signal and cannot be handed one
 * the radar did not raise. A pending or unsupported radar is a record too: it
 * says the tender was not checked, which an absent record could not.
 */

/** The record's length budget: a heavily flagged tender is summarised, never cut mid-signal. */
export const RADAR_RECORD_MAX_CHARS = 7_000;
const FINDINGS_SHOWN = 3;
const QUOTE_CHARS = 280;

const RANK: Readonly<Record<RadarSeverity, number>> = { high: 0, medium: 1, low: 2, info: 3 };

const BASIS: Readonly<Record<RadarBasis, string>> = {
  rule: 'a written Bank rule',
  peer: 'comparable awards in the country',
  fact: 'two published facts that should agree',
};

const FRAMING =
  "Pintell's risk radar runs deterministic checks over published data. A signal is a question to raise with the buyer before bidding, never a finding of wrongdoing. Checks are named here in plain words; name them so in an answer.";

function factsLine(facts: RadarFinding['facts']): string {
  const text = factsText(facts);
  return text === '' ? '' : ` ${text}.`;
}

function quoteOf(evidence: RadarEvidence): string {
  const quote = evidence.quote.replace(/\s+/gu, ' ').trim();
  const cut = quote.length > QUOTE_CHARS ? `${quote.slice(0, QUOTE_CHARS - 1)}…` : quote;
  const where = evidence.url ?? evidence.noticeId ?? 'computed by the radar';
  return `   Evidence (${evidence.kind.replace(/_/gu, ' ')}): "${cut}" — ${where}`;
}

/** The rule's governing words, so an answer can say what the Bank requires and where. */
function ruleLine(rule: RadarRule): string {
  const words = rule.highlights.length > 0 ? rule.highlights.join(' … ') : rule.quote;
  const cut = words.length > QUOTE_CHARS ? `${words.slice(0, QUOTE_CHARS - 1)}…` : words;
  return `   Bank rule (${rule.title}, ${rule.paragraph}): "${cut}" — ${rule.url}`;
}

function signalBlock(result: RadarResult, index: number): string {
  const level = result.severity ?? 'info';
  const head = `${String(index + 1)}. [${level}] ${plainWords(result.code)} — about the ${result.scope}, measured against ${BASIS[result.basis]}.`;
  const findings = result.findings.slice(0, FINDINGS_SHOWN).flatMap((finding) => {
    const line = `   Finding [${finding.severity}, ${plainWords(finding.confidence)}]:${factsLine(finding.facts)}`;
    const first = finding.evidence[0];
    return first === undefined ? [line] : [line, quoteOf(first)];
  });
  const more =
    result.findings.length > FINDINGS_SHOWN
      ? [
          `   …and ${String(result.findings.length - FINDINGS_SHOWN)} more findings on the tender page.`,
        ]
      : [];
  const rule = result.rule === undefined ? [] : [ruleLine(result.rule)];
  return [head, ...rule, ...findings, ...more].join('\n');
}

function codes(results: readonly RadarResult[], withReason: boolean): string {
  return results
    .map((result) =>
      withReason && result.reason !== null
        ? `${plainWords(result.code)} (${plainWords(result.reason)})`
        : plainWords(result.code),
    )
    .join(', ');
}

/** The record for one notice's radar, as `GET /v1/tenders/:id/radar` answers it. */
export function radarRecord(noticeId: string, radar: TenderRadarResponse): ChatRecord {
  const base = {
    id: `record:${noticeId}:radar`,
    noticeId,
    title: 'Risk radar of this tender (Pintell’s own checks)',
    section: 'radar' as const,
  };
  if (radar.state === 'unsupported') {
    return {
      ...base,
      content: `The risk radar checks World Bank notices only; ${noticeId} was not checked. No signal here says nothing about risk.`,
    };
  }
  if (radar.state === 'pending') {
    return {
      ...base,
      content: `The risk radar has not checked ${noticeId} under its current rules yet. Nothing is known about its signals: this is not a clean result.`,
    };
  }
  const signals = radar.results
    .filter((result) => result.outcome === 'signal')
    .sort((left, right) => RANK[left.severity ?? 'info'] - RANK[right.severity ?? 'info']);
  const clear = radar.results.filter((result) => result.outcome === 'clear');
  const notChecked = radar.results.filter((result) => result.outcome === 'not_checked');
  const head = `${FRAMING} Checked ${radar.computedAt.slice(0, 16).replace('T', ' ')} UTC.`;
  const tail = [
    signals.length === 0 ? 'No check raised a signal.' : 'No other check raised a signal.',
    clear.length === 0
      ? ''
      : `Ran and found nothing (${String(clear.length)}): ${codes(clear, false)}.`,
    notChecked.length === 0
      ? ''
      : `Could not run for missing data, so not clean (${String(notChecked.length)}): ${codes(notChecked, true)}.`,
    radar.projectPending === true
      ? "The buyer's record and the project's health have not been checked under the current rules yet: those checks are missing from this record, which is not a clean result for them."
      : '',
    'Every source text is in the risk-signals section of the tender page.',
  ].filter((line) => line !== '');
  const more = (rest: readonly RadarResult[]) =>
    `…and ${String(rest.length)} more signals (${codes(rest, false)}) on the tender page.`;
  // Room for the longest "more" line, so whatever is left out is still named.
  const budget =
    RADAR_RECORD_MAX_CHARS - head.length - tail.join('\n').length - more(signals).length - 60;
  const blocks: string[] = [];
  let used = 0;
  for (const [index, result] of signals.entries()) {
    const block = signalBlock(result, index);
    if (used + block.length > budget) {
      blocks.push(more(signals.slice(index)));
      break;
    }
    blocks.push(block);
    used += block.length + 1;
  }
  const listed =
    signals.length === 0 ? [] : [`Signals raised (${String(signals.length)}):`, ...blocks];
  return { ...base, content: [head, ...listed, ...tail].join('\n') };
}
