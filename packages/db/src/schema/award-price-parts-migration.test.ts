import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { awardPricePartsSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

const MIGRATION = join(import.meta.dirname, '..', '..', 'migrations', '0038_award_price_parts.sql');

function statements(): string[] {
  return readFileSync(MIGRATION, 'utf8')
    .split('--> statement-breakpoint')
    .map((statement) => statement.trim())
    .filter((statement) => statement !== '');
}

describe('migration 0038: every currency part of an award price', () => {
  it('only adds nullable columns, so it is instant and safe on a filled database', () => {
    const added = statements();
    expect(added).toHaveLength(2);
    for (const statement of added) {
      expect(statement).toMatch(
        /^ALTER TABLE "(?:award_bidders|contract_awards)" ADD COLUMN "price_parts" jsonb;$/u,
      );
    }
  });

  it('holds a contract priced in two currencies part by part', () => {
    const parts = {
      bidPriceOpening: [{ currency: 'UZS', amount: '103663626810.00' }],
      evaluatedPrice: [{ currency: 'UZS', amount: '94239627770.40' }],
      contractPrice: [
        { currency: 'USD', amount: '9526957.95' },
        { currency: 'UZS', amount: '20732732614.47' },
      ],
    };
    expect(awardPricePartsSchema.parse(parts)).toEqual(parts);
    expect(
      awardPricePartsSchema.safeParse({
        ...parts,
        contractPrice: [{ currency: 'USD', amount: '9,526,957.95' }],
      }).success,
    ).toBe(false);
  });
});
