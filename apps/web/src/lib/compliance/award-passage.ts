import type { SimilarAward } from '@pintell/contracts';

import { citationKey, type DockedCitation } from '@/lib/citations/dock-store';

/**
 * The sentence a similar award was matched on, as a citation the dock can
 * open in its own notice (legacy `SimilarWinnersPanel`: a passage is a
 * citation, not a caption). Null when the API could not locate it exactly —
 * the sentence is then shown, but nothing is highlighted on a guess.
 */
export function awardPassage(award: SimilarAward): DockedCitation | null {
  const citation = award.matchCitation;
  if (citation === null || citation.kind === 'record') {
    return null;
  }
  return {
    key: citationKey(citation),
    title: award.title,
    sourceType: 'award',
    noticeId: award.noticeId,
    page: citation.kind === 'pdf' ? citation.page : null,
    snippet: award.matchPassage,
    citation,
  };
}
