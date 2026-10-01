'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/** Legacy `FilterPanel`: a list follows the words 350 ms after the last keystroke. */
export const TYPING_DELAY_MS = 350;
const MAX_QUERY_CHARS = 200;

function words(text: string): string | undefined {
  const trimmed = text.trim().slice(0, MAX_QUERY_CHARS);
  return trimmed === '' ? undefined : trimmed;
}

export interface TypedQuery {
  /** Key for the uncontrolled field: it changes only when the URL's words change for another reason. */
  generation: number;
  /** A keystroke: commits the words once typing pauses, replacing the history entry. */
  type: (text: string) => void;
  /** Enter: commits at once, as a new history entry. */
  submit: (text: string) => void;
}

/**
 * Search-as-you-type over a URL-held query. The field stays uncontrolled, so
 * typing never waits for a render; it is reset (by `generation`) only when
 * the query in the URL changes for another reason — a chip removed, the back
 * button — while the answers to its own searches, including late ones that
 * arrive out of order, are recognised and leave the caret alone.
 */
export function useTypedQuery(
  current: string | undefined,
  commit: (query: string | undefined, options: { replace: boolean }) => void,
  delayMs: number = TYPING_DELAY_MS,
): TypedQuery {
  const [seen, setSeen] = useState(current);
  const [sent, setSent] = useState<(string | undefined)[]>([current]);
  const [generation, setGeneration] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  if (current !== seen) {
    setSeen(current);
    const answered = sent.lastIndexOf(current);
    if (answered === -1) {
      setSent([current]);
      setGeneration((value) => value + 1);
    } else {
      setSent(sent.slice(answered));
    }
  }

  const cancel = useCallback(() => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);
  useEffect(() => cancel, [cancel]);

  function send(text: string, replace: boolean): void {
    cancel();
    const query = words(text);
    if (query === sent.at(-1)) {
      return;
    }
    setSent((previous) => [...previous, query]);
    commit(query, { replace });
  }

  // The pause may outlast a render (another filter applied meanwhile): the
  // timer calls the latest `send`, which commits against the latest state.
  const latest = useRef(send);
  useEffect(() => {
    latest.current = send;
  });

  return {
    generation,
    type: (text) => {
      cancel();
      timer.current = setTimeout(() => {
        latest.current(text, true);
      }, delayMs);
    },
    submit: (text) => {
      send(text, false);
    },
  };
}
