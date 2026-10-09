import { describe, expect, it } from 'vitest';

import { withSessionTimeouts } from './database.module.js';

const timeouts = { statementTimeoutMs: 25_000, idleInTransactionTimeoutMs: 60_000 };

describe('withSessionTimeouts', () => {
  it('adds both timeouts as startup parameters', () => {
    expect(withSessionTimeouts('postgres://u:p@db:5432/pintell', timeouts)).toBe(
      'postgres://u:p@db:5432/pintell?statement_timeout=25000&idle_in_transaction_session_timeout=60000',
    );
  });

  it('keeps existing parameters and multi-host URLs intact', () => {
    expect(
      withSessionTimeouts('postgres://u:p%40ss@a:5432,b:5432/pintell?sslmode=require', {
        statementTimeoutMs: 5000,
        idleInTransactionTimeoutMs: 0,
      }),
    ).toBe('postgres://u:p%40ss@a:5432,b:5432/pintell?sslmode=require&statement_timeout=5000');
  });

  it('leaves the URL alone when both are switched off', () => {
    const url = 'postgres://u:p@db/pintell';
    expect(withSessionTimeouts(url, { statementTimeoutMs: 0, idleInTransactionTimeoutMs: 0 })).toBe(
      url,
    );
  });
});
