import type { StreamError, TorLetter, TorLetterStreamEvent } from '@pintell/contracts';

export type TorLetterState =
  | { status: 'idle' }
  | { status: 'drafting'; draft: string }
  | { status: 'done'; letter: TorLetter }
  | { status: 'failed'; draft: string; error: StreamError | Error };

/** Folds the letter stream: `draft` deltas append, one terminal `letter` or `error` ends it. */
export function torLetterReducer(
  state: TorLetterState,
  event: TorLetterStreamEvent | { event: 'start' } | { event: 'failure'; error: Error },
): TorLetterState {
  const draft = state.status === 'drafting' || state.status === 'failed' ? state.draft : '';
  switch (event.event) {
    case 'start':
      return { status: 'drafting', draft: '' };
    case 'draft':
      return state.status === 'drafting'
        ? { status: 'drafting', draft: draft + event.data.delta }
        : state;
    case 'letter':
      return { status: 'done', letter: event.data };
    case 'error':
      return { status: 'failed', draft, error: event.data };
    case 'failure':
      return state.status === 'done' ? state : { status: 'failed', draft, error: event.error };
  }
}

/** The finished letter as a plain-text file: recipient, subject, body. */
export function letterAsText(letter: TorLetter, labels: { to: string; subject: string }): string {
  const recipient = [letter.recipient.name, letter.recipient.organization, letter.recipient.email]
    .filter((part): part is string => part !== null && part.trim() !== '')
    .join(', ');
  const head = recipient === '' ? [] : [`${labels.to}: ${recipient}`];
  return [...head, `${labels.subject}: ${letter.subject}`, '', letter.body, ''].join('\n');
}
