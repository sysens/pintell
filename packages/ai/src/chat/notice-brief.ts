import type { OpportunityDetails } from '@pintell/contracts';

/**
 * What the bank's own form says the tender asks for — the expertise sought,
 * the objective and each key position's minimum qualifications — so "what
 * experience does the expert need?" has a citable answer even when keyword
 * search finds no passage (ADB-CSRN-120809). Copied from the stored notice,
 * trimmed to a budget; never paraphrased.
 */

/** The brief's length budget inside the current-notice record. */
export const NOTICE_BRIEF_MAX_CHARS = 3_500;
const OBJECTIVE_CHARS = 700;
const QUALIFICATIONS_CHARS = 900;
const POSITIONS_SHOWN = 4;

export interface NoticeBriefPosition {
  readonly title: string;
  readonly qualifications: string | null;
}

export interface NoticeBrief {
  readonly expertise: readonly string[];
  readonly objective: string | null;
  readonly positions: readonly NoticeBriefPosition[];
}

function clip(text: string, max: number): string {
  const flat = text.replace(/\s+/gu, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

/** The brief of a stored notice's opportunity details; null when its form says none of it. */
export function noticeBrief(
  opportunity: Pick<OpportunityDetails, 'terms' | 'positions'> | null,
): NoticeBrief | null {
  if (opportunity === null) {
    return null;
  }
  const terms = opportunity.terms;
  const brief: NoticeBrief = {
    expertise: terms?.expertise ?? [],
    objective: terms?.objective ?? null,
    positions: opportunity.positions.map((position) => ({
      title: position.title,
      qualifications: position.minimumQualifications,
    })),
  };
  const empty =
    brief.expertise.length === 0 && brief.objective === null && brief.positions.length === 0;
  return empty ? null : brief;
}

/** The brief as record lines, cut whole at the budget so no line ends mid-word. */
export function renderNoticeBrief(brief: NoticeBrief, maxChars = NOTICE_BRIEF_MAX_CHARS): string {
  const lines: string[] = [];
  if (brief.expertise.length > 0) {
    lines.push(`Expertise sought: ${brief.expertise.join('; ')}.`);
  }
  if (brief.objective !== null && brief.objective.trim() !== '') {
    lines.push(`Objective: ${clip(brief.objective, OBJECTIVE_CHARS)}`);
  }
  const shown = brief.positions.slice(0, POSITIONS_SHOWN);
  if (shown.length > 0) {
    // Each shown position gets an equal share of what the lines above leave,
    // so a fourth expert is not crowded out by the first one's qualifications.
    const left = maxChars - lines.reduce((total, line) => total + line.length + 1, 0) - 200;
    const share = Math.min(QUALIFICATIONS_CHARS, Math.floor(left / shown.length) - 40);
    lines.push('Key positions and their minimum qualifications, as the notice states them:');
    for (const position of shown) {
      const qualifications =
        position.qualifications === null || position.qualifications.trim() === ''
          ? 'not stated'
          : clip(position.qualifications, Math.max(share, 120));
      lines.push(`- ${position.title}: ${qualifications}`);
    }
    if (brief.positions.length > shown.length) {
      lines.push(
        `…and ${String(brief.positions.length - shown.length)} more positions on the tender page.`,
      );
    }
  }
  const kept: string[] = [];
  let used = 0;
  for (const line of lines) {
    if (used + line.length + 1 > maxChars) {
      kept.push('…the rest is on the tender page.');
      break;
    }
    kept.push(line);
    used += line.length + 1;
  }
  return kept.join('\n');
}
