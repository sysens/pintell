import { is } from 'drizzle-orm';
import { PgTable, getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import * as schema from './index.js';

// Tables, enums, relations, helper functions and EMBEDDING_DIMENSIONS.
const exported: (object | number)[] = Object.values(schema);
const tables = exported.filter((value): value is PgTable => is(value, PgTable));
const configs = tables.map((table) => getTableConfig(table));

describe('schema invariants', () => {
  it('exports every table', () => {
    expect(configs).toHaveLength(66);
  });

  it('gives every foreign key an explicit ON DELETE action', () => {
    const implicit = configs.flatMap((config) =>
      config.foreignKeys
        .filter((foreignKey) => foreignKey.onDelete === undefined)
        .map((foreignKey) => `${config.name}.${foreignKey.getName()}`),
    );
    expect(implicit).toEqual([]);
  });

  it('gives every table a primary key', () => {
    const withoutKey = configs
      .filter(
        (config) =>
          config.primaryKeys.length === 0 && !config.columns.some((column) => column.primary),
      )
      .map((config) => config.name);
    expect(withoutKey).toEqual([]);
  });

  it('never reuses an index or constraint name (they share one namespace per schema)', () => {
    const names = configs.flatMap((config) => [
      ...config.indexes.map((index) => index.config.name ?? ''),
      ...config.checks.map((check) => check.name),
      ...config.uniqueConstraints.map((constraint) => constraint.getName() ?? ''),
    ]);
    expect(names).not.toContain('');
    expect(names.length - new Set(names).size).toBe(0);
  });

  it('keeps generated columns out of the insert type', () => {
    const noticeInsert: typeof schema.notices.$inferInsert = {
      id: 'OP00459233',
      source: 'worldbank',
    };
    expect(Object.keys(noticeInsert)).not.toContain('searchVector');
    expect(schema.notices.searchVector.generated?.type).toBe('always');
    expect(schema.chunks.searchVector.generated?.type).toBe('always');
  });
});
