import type { AiFailureReason } from '../../core/failure.js';
import type { SearchAnswerRequest, SearchAnswerResult, SearchProvider } from '../search-provider.js';

export type ScriptedAnswer = string | { failure: AiFailureReason };

/** A web-searching provider that answers from a script and records every request. */
export class ScriptedSearch implements SearchProvider {
  readonly name = 'gemini' as const;
  readonly requests: SearchAnswerRequest[] = [];
  private readonly script: ScriptedAnswer[];

  constructor(script: ScriptedAnswer[]) {
    this.script = [...script];
  }

  searchAnswer(request: SearchAnswerRequest): Promise<SearchAnswerResult> {
    this.requests.push(request);
    const next = this.script.shift();
    if (next === undefined) {
      return Promise.reject(new Error('More searches than scripted'));
    }
    if (typeof next !== 'string') {
      return Promise.resolve({ ok: false, provider: this.name, reason: next.failure, message: 'scripted' });
    }
    return Promise.resolve({
      ok: true,
      provider: this.name,
      text: next,
      model: 'gemini-2.5-flash',
      webSearchRequests: 1,
      costUsd: 0,
    });
  }
}
