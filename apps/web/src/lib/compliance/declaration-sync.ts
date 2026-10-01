import { ensureError, type Declaration } from '@pintell/contracts';

/** A vendor's answer to one criterion; null is "not answered", never "no". */
export type Answer = Declaration | null;

interface Entry {
  /** What the switch shows: the vendor's latest press. */
  desired: Answer;
  /** The answer being written right now; undefined when no write is in flight. */
  sending: Answer | undefined;
}

/** Stores one answer and resolves with the assessment recomputed with it. */
export type DeclarationWriter<Result> = (requirementId: string, answer: Answer) => Promise<Result>;

export interface DeclarationSyncOptions<Result> {
  /** Every requirement's stored answer, as a result reports it. */
  readAnswers: (result: Result) => ReadonlyMap<string, Answer>;
  /** A result newer than any shown so far; older ones arriving late are dropped. */
  onResult: (result: Result) => void;
  onError: (requirementId: string, error: Error) => void;
  /** Nothing is in flight but an answer is still unconfirmed: read the assessment again. */
  onStale: () => void;
  /** The optimistic state changed; re-render. */
  onChange: () => void;
}

/**
 * Optimistic declarations that fast consecutive presses cannot scramble.
 *
 * Ported from the legacy compliance page, where clearing every optimistic
 * answer on any fresh assessment made presses appear to go missing: a vendor
 * working down twenty criteria presses the next one while the previous round
 * trip is in the air, and responses do not arrive in the order they were sent.
 * The rules here:
 *
 * - an optimistic answer is dropped only when the server reports that same
 *   answer and no write for that requirement is in flight (a stale response
 *   cannot confirm a newer press);
 * - one write per requirement at a time: presses made meanwhile are coalesced
 *   and the latest is sent when the current write settles, so the server can
 *   never apply two answers to one requirement out of order;
 * - a response is shown only if it belongs to a write sent after the one
 *   currently shown; when everything has settled and an answer is still
 *   unconfirmed, the assessment is read again rather than guessed;
 * - a failed write rolls its answer back (unless a newer press is queued),
 *   because a switch that kept its position after a failed save would claim
 *   something that was never recorded.
 */
export class DeclarationSync<Result> {
  private entries = new Map<string, Entry>();
  private sequence = 0;
  private shown = 0;
  /** The writer of the latest press: a follow-up write uses the page's current settings. */
  private writer: DeclarationWriter<Result> | null = null;
  private readonly options: DeclarationSyncOptions<Result>;

  constructor(options: DeclarationSyncOptions<Result>) {
    this.options = options;
  }

  /** The answer to display for a requirement, given what the server last said. */
  answer(requirementId: string, stored: Answer): Answer {
    const entry = this.entries.get(requirementId);
    return entry === undefined ? stored : entry.desired;
  }

  saving(requirementId: string): boolean {
    return this.entries.get(requirementId)?.sending !== undefined;
  }

  /** True while any write is in flight. */
  busy(): boolean {
    return [...this.entries.values()].some((entry) => entry.sending !== undefined);
  }

  press(requirementId: string, answer: Answer, write: DeclarationWriter<Result>): void {
    this.writer = write;
    const entry = this.entries.get(requirementId);
    if (entry?.sending !== undefined) {
      this.entries.set(requirementId, { ...entry, desired: answer });
      this.options.onChange();
      return;
    }
    this.entries.set(requirementId, { desired: answer, sending: answer });
    this.options.onChange();
    void this.send(requirementId, answer);
  }

  /** Drops the optimistic answers a fresh assessment confirms. */
  reconcile(stored: ReadonlyMap<string, Answer>): void {
    let changed = false;
    for (const [id, entry] of this.entries) {
      if (entry.sending === undefined && (stored.get(id) ?? null) === entry.desired) {
        this.entries.delete(id);
        changed = true;
      }
    }
    if (changed) {
      this.options.onChange();
    }
  }

  private async send(requirementId: string, answer: Answer): Promise<void> {
    const write = this.writer;
    if (write === null) {
      return;
    }
    this.sequence += 1;
    const sequence = this.sequence;
    let result: Result;
    try {
      result = await write(requirementId, answer);
    } catch (caught) {
      this.settle(requirementId, answer, ensureError(caught));
      this.checkQuiet();
      return;
    }
    if (sequence > this.shown) {
      this.shown = sequence;
      this.options.onResult(result);
    }
    this.settle(requirementId, answer, null);
    if (sequence === this.shown) {
      this.reconcile(this.options.readAnswers(result));
    }
    this.checkQuiet();
  }

  private settle(requirementId: string, sent: Answer, error: Error | null): void {
    const entry = this.entries.get(requirementId);
    if (entry === undefined) {
      return;
    }
    if (entry.desired !== sent) {
      this.entries.set(requirementId, { desired: entry.desired, sending: entry.desired });
      this.options.onChange();
      void this.send(requirementId, entry.desired);
      return;
    }
    if (error !== null) {
      this.entries.delete(requirementId);
      this.options.onError(requirementId, error);
    } else {
      this.entries.set(requirementId, { desired: entry.desired, sending: undefined });
    }
    this.options.onChange();
  }

  private checkQuiet(): void {
    if (!this.busy() && this.entries.size > 0) {
      this.options.onStale();
    }
  }
}
