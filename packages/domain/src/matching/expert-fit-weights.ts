import type { FitGroup, GroupWeights } from './expert-fit-grade.js';

/*
 * The weights a Request for Proposals gives the three sub-criteria its key
 * experts are scored on. The World Bank's standard Data Sheet states them in
 * one block, in this order:
 *
 *   1) General qualifications (general education, training, and experience): 20%
 *   2) Adequacy for the Assignment (relevant education, training, experience
 *      in the sector/similar assignments): 70%
 *   3) Relevant experience in the region (working level fluency in local
 *      language(s)/knowledge of local culture ...): 10%
 *
 * Read from the text with no model: the block is standard wording, and a
 * reading that finds less than all three, or three that do not make 100, is
 * no reading — the fit then keeps its usual weights.
 */

const LABELS: Readonly<Record<FitGroup, RegExp>> = {
  general: /general\s+qualifications?|общ(?:ая|ие)\s+квалификаци/iu,
  adequacy: /adequacy\s+for\s+the\s+assignment|соответстви\p{L}*\s+(?:для\s+)?задани/iu,
  region: /experience\s+in\s+the\s+region|опыт\p{L}*\s+(?:работы\s+)?в\s+регион/iu,
};

/** Where a block starts: the first sub-criterion's label, wherever it stands. */
const BLOCK_START = new RegExp(LABELS.general.source, 'giu');
/** The three sub-criteria and their percentages fit in this many characters. */
const BLOCK_CHARS = 1500;
/** A label's percentage: the first one within a few lines after it. */
const PERCENT_AFTER = /^[^%]{0,300}?(\d{1,3})\s*%/u;

function percentAfter(block: string, label: RegExp): number | null {
  const found = label.exec(block);
  if (found === null) {
    return null;
  }
  const figure = PERCENT_AFTER.exec(block.slice(found.index + found[0].length))?.[1];
  return figure === undefined ? null : Number(figure);
}

/** The Data Sheet's weights of the three sub-criteria, or null where the text states no full set. */
export function dataSheetGroupWeights(text: string): GroupWeights | null {
  for (const start of text.matchAll(BLOCK_START)) {
    const block = text.slice(start.index, start.index + BLOCK_CHARS);
    const general = percentAfter(block, LABELS.general);
    const adequacy = percentAfter(block, LABELS.adequacy);
    const region = percentAfter(block, LABELS.region);
    if (
      general !== null &&
      adequacy !== null &&
      region !== null &&
      general + adequacy + region === 100
    ) {
      return { general, adequacy, region };
    }
  }
  return null;
}
