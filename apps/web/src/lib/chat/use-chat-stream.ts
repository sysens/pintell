'use client';

import { ensureError, type ChatMessage, type Conversation } from '@pintell/contracts';
import { useLocale } from 'next-intl';
import { useCallback, useEffect, useReducer, useRef } from 'react';

import { useApiClient } from '@/lib/api/browser';

import { liveAnswerReducer, type LiveAnswer } from './stream-reducer';

export interface AskScope {
  conversationId?: string;
  noticeId?: string;
}

export interface ChatStream {
  live: LiveAnswer | null;
  ask: (question: string, scope: AskScope) => Promise<void>;
  /** Stops the answer being written and forgets it. */
  stop: () => void;
}

/**
 * One streamed answer at a time. A new question, `stop()` and unmounting
 * (leaving the chat) abort the request, so no stream outlives the page that
 * shows it; `onFirstEvent` fires once the server has actually started.
 */
export function useChatStream(
  onAnswer: (message: ChatMessage, conversation: Conversation) => void,
  onFirstEvent?: () => void,
): ChatStream {
  const api = useApiClient();
  const locale = useLocale();
  const [live, dispatch] = useReducer(liveAnswerReducer, null);
  const controller = useRef<AbortController | null>(null);
  const callbacks = useRef({ onAnswer, onFirstEvent });

  useEffect(() => {
    callbacks.current = { onAnswer, onFirstEvent };
  }, [onAnswer, onFirstEvent]);

  useEffect(
    () => () => {
      controller.current?.abort();
    },
    [],
  );

  const ask = useCallback(
    async (question: string, scope: AskScope) => {
      controller.current?.abort();
      const current = new AbortController();
      controller.current = current;
      dispatch({ type: 'start', question });
      let first = true;
      try {
        for await (const event of api.streamChat(
          { question, locale, ...scope },
          { signal: current.signal },
        )) {
          if (first) {
            first = false;
            callbacks.current.onFirstEvent?.();
          }
          dispatch({ type: 'event', event });
          if (event.event === 'answer') {
            callbacks.current.onAnswer(event.data.message, event.data.conversation);
          }
        }
      } catch (caught) {
        if (!current.signal.aborted) {
          dispatch({ type: 'failure', error: ensureError(caught) });
        }
      }
    },
    [api, locale],
  );

  const stop = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    dispatch({ type: 'reset' });
  }, []);

  return { live, ask, stop };
}
