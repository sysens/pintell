import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { type JsonValue, jsonObjectSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

const JOURNAL = join(import.meta.dirname, '..', '..', 'migrations', 'meta', '_journal.json');

interface JournalEntry {
  idx: number;
  when: number;
  tag: string;
}

function journalEntry(value: JsonValue): JournalEntry {
  const entry = jsonObjectSchema.parse(value);
  const { idx, when, tag } = entry;
  if (typeof idx !== 'number' || typeof when !== 'number' || typeof tag !== 'string') {
    throw new Error(`malformed journal entry: ${JSON.stringify(entry)}`);
  }
  return { idx, when, tag };
}

function journalEntries(): JournalEntry[] {
  const { entries } = jsonObjectSchema.parse(JSON.parse(readFileSync(JOURNAL, 'utf8')));
  if (!Array.isArray(entries)) {
    throw new Error('meta/_journal.json has no entries');
  }
  return entries.map(journalEntry);
}

// Drizzle's migrator applies a journal entry only when its `when` is later than the
// newest migration already applied (it compares timestamps, not tags). A migration
// generated on a branch before main's latest one, and merged after it, carries an
// earlier `when`: every database already past main's latest skips it, silently and for
// good, while a fresh database applies it. Regenerate such a migration on top of main
// (or give its entry a `when` later than the previous one) before merging.
describe('migration journal', () => {
  const entries = journalEntries();

  it('numbers its entries 0, 1, 2, … in file order', () => {
    expect(entries.map((entry) => entry.idx)).toEqual(entries.map((_, index) => index));
  });

  it('dates every entry strictly later than the one before it', () => {
    entries.slice(1).forEach((entry, index) => {
      const previous = entries[index];
      expect(
        entry.when,
        `${entry.tag} must be dated after ${previous?.tag ?? 'the previous entry'}`,
      ).toBeGreaterThan(previous?.when ?? Number.NEGATIVE_INFINITY);
    });
  });
});
