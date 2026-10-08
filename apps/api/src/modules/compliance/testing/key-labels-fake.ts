import type { LocalizedText } from '@pintell/contracts';

import { STUB_DATABASE } from '../../member/testing/stubs.js';
import { KeyLabelsRepository } from '../key-labels.repository.js';
import type { KeyLabels } from '../requirement-view.js';

/** The vocabulary's names held in memory; `asked` records the keys requested. */
export class FakeKeyLabels extends KeyLabelsRepository {
  asked: string[] = [];

  constructor(private readonly names: Readonly<Record<string, LocalizedText>> = {}) {
    super(STUB_DATABASE);
  }

  override labels(keys: readonly string[]): Promise<KeyLabels> {
    this.asked = [...keys];
    return Promise.resolve(
      new Map(
        keys.flatMap((key): [string, LocalizedText][] => {
          const name = this.names[key];
          return name === undefined ? [] : [[key, name]];
        }),
      ),
    );
  }
}
