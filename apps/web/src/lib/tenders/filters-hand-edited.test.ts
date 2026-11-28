import { describe, expect, it } from 'vitest';

import { parseTenderQuery } from './filters';

/** What a hand-typed or hand-edited list address is read as. */
describe('parseTenderQuery on a hand-edited URL', () => {
  it('has nothing to say about a URL it read in full, or about parameters that are not its own', () => {
    expect(
      parseTenderQuery({ source: 'adb', q: 'road', page: '2', utm_source: 'mail' }).ignored,
    ).toEqual([]);
    expect(parseTenderQuery({ q: 'a'.repeat(300), category: 'works' }).ignored).toEqual([
      'q',
      'category',
    ]);
  });

  it('reads keywords in any letter case', () => {
    const { query, ignored } = parseTenderQuery({
      source: 'EBRD',
      stage: 'Open',
      category: 'Consulting',
      sort: 'DEADLINE',
    });
    expect(query).toMatchObject({
      source: ['ebrd'],
      stage: ['open'],
      category: ['consulting'],
      sort: 'deadline',
    });
    expect(ignored).toEqual([]);
  });

  it('reads a checkbox as a browser submits it', () => {
    const { query, ignored } = parseTenderQuery({
      hasDocuments: 'on',
      hasDeadline: 'on',
      hasProject: '0',
    });
    expect(query).toMatchObject({ hasDocuments: true, hasDeadline: true, hasProject: false });
    expect(ignored).toEqual([]);
    expect(parseTenderQuery({ hasDocuments: 'false' }).query.hasDocuments).toBeUndefined();
  });

  it('reads a reversed range the right way round instead of cutting it to its start', () => {
    const { query } = parseTenderQuery({
      deadlineFrom: '2026-10-10',
      deadlineTo: '2026-10-01',
      publishedFrom: '2026-11-20',
      publishedTo: '2026-11-01',
      budgetMin: '5000000',
      budgetMax: '1000',
    });
    expect(query).toMatchObject({
      deadlineFrom: '2026-10-01',
      deadlineTo: '2026-10-10',
      publishedFrom: '2026-11-01',
      publishedTo: '2026-11-20',
      budgetMin: 1000,
      budgetMax: 5_000_000,
    });
    expect(parseTenderQuery({ deadlineTo: '2026-10-01' }).query).toMatchObject({
      deadlineFrom: undefined,
      deadlineTo: '2026-10-01',
    });
  });
});
