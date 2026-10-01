import { create } from 'zustand';

/** A question asked from a tender page, waiting for the chat page to send it. */
export interface ChatHandoff {
  noticeId: string;
  question: string;
}

interface HandoffState {
  pending: ChatHandoff | null;
  hand: (handoff: ChatHandoff) => void;
  /** Takes the pending question once; a second read finds nothing. */
  take: (noticeId: string) => ChatHandoff | null;
}

/**
 * The launcher on the tender page hands its question over in memory rather
 * than in the URL: questions stay out of addresses, history and access logs
 * (the API takes them in a body for the same reason). A reload loses the
 * question but keeps the tender scope, which does travel in the URL.
 */
export const useChatHandoff = create<HandoffState>()((set, get) => ({
  pending: null,
  hand: (handoff) => {
    set({ pending: handoff });
  },
  take: (noticeId) => {
    const { pending } = get();
    if (pending?.noticeId !== noticeId) {
      return null;
    }
    set({ pending: null });
    return pending;
  },
}));
