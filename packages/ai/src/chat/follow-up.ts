import type { ChatTurn } from './build-request.js';

/**
 * Words up to which a question is treated as a fragment of the previous one
 * (legacy `FOLLOW_UP_WORDS`). Six covers "va uning muddati qachon?" and
 * "yana shunga oʻxshash tenderlar bormi?" without catching a sentence that
 * carries its own subject.
 */
export const FOLLOW_UP_WORDS = 6;

/** Characters of the joined query, as in the legacy chat. */
export const RETRIEVAL_QUERY_MAX_CHARS = 400;

/**
 * What is searched for a question, given the thread before it (legacy
 * `retrieval_query`). A follow-up is often unsearchable alone: "and when does
 * it close?" has no subject, and retrieving on it returns whatever passages
 * discuss deadlines. Joining it to the previous question gives it one.
 *
 * A heuristic on purpose: a model call rewriting the follow-up would be
 * better, but it puts a second metered call and failure mode in front of
 * every turn. A fully formed question is left alone, so a new subject in an
 * old thread is not dragged back to the previous one. Only retrieval sees the
 * joined text; the model still reads the question as asked, with the history.
 */
export function retrievalQuery(question: string, history: readonly ChatTurn[]): string {
  const words = question.split(/\s+/u).filter((word) => word !== '');
  if (words.length > FOLLOW_UP_WORDS) {
    return question;
  }
  const previous = history.findLast((turn) => turn.role === 'user' && turn.text.trim() !== '');
  if (previous === undefined) {
    return question;
  }
  return `${previous.text.trim()} ${question.trim()}`.slice(0, RETRIEVAL_QUERY_MAX_CHARS);
}
