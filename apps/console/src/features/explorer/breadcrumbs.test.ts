import { describe, expect, it } from 'vitest';

import { buildExplorerTrail, pickContext } from './breadcrumbs';

describe('buildExplorerTrail', () => {
  it('is the project list alone at the top, as the current page', () => {
    expect(buildExplorerTrail({ level: 'projects' })).toEqual([
      { level: 'projects', id: null, href: null },
    ]);
  });

  it('leads from a project back to the project list', () => {
    expect(buildExplorerTrail({ level: 'project', projectId: 'P123456' })).toEqual([
      { level: 'projects', id: null, href: '/explorer' },
      { level: 'project', id: 'P123456', href: null },
    ]);
  });

  it('puts the project above a notice when the way down went through it', () => {
    expect(
      buildExplorerTrail({ level: 'notice', noticeId: 'OP00312345', projectId: 'P123456' }),
    ).toEqual([
      { level: 'projects', id: null, href: '/explorer' },
      { level: 'project', id: 'P123456', href: '/explorer/projects/P123456' },
      { level: 'notice', id: 'OP00312345', href: null },
    ]);
  });

  it('skips the project level for a notice reached without one', () => {
    expect(buildExplorerTrail({ level: 'notice', noticeId: 'OP00312345' })).toEqual([
      { level: 'projects', id: null, href: '/explorer' },
      { level: 'notice', id: 'OP00312345', href: null },
    ]);
  });

  it('carries the project into the notice link above a document', () => {
    expect(
      buildExplorerTrail({
        level: 'document',
        documentId: 'doc_42',
        noticeId: 'OP00312345',
        projectId: 'P123456',
      }),
    ).toEqual([
      { level: 'projects', id: null, href: '/explorer' },
      { level: 'project', id: 'P123456', href: '/explorer/projects/P123456' },
      { level: 'notice', id: 'OP00312345', href: '/explorer/notices/OP00312345?project=P123456' },
      { level: 'document', id: 'doc_42', href: null },
    ]);
  });

  it('keeps whatever context is known for a document and drops the rest', () => {
    expect(
      buildExplorerTrail({ level: 'document', documentId: 'doc_42', noticeId: 'ADB-58123:01' }),
    ).toEqual([
      { level: 'projects', id: null, href: '/explorer' },
      { level: 'notice', id: 'ADB-58123:01', href: '/explorer/notices/ADB-58123%3A01' },
      { level: 'document', id: 'doc_42', href: null },
    ]);
    expect(buildExplorerTrail({ level: 'document', documentId: 'doc_42' })).toEqual([
      { level: 'projects', id: null, href: '/explorer' },
      { level: 'document', id: 'doc_42', href: null },
    ]);
  });
});

describe('pickContext', () => {
  it('keeps the id from the URL when the record confirms it', () => {
    expect(pickContext('OP002', ['OP001', 'OP002'])).toBe('OP002');
  });

  it('ignores an id the record does not list', () => {
    expect(pickContext('OP999', ['OP001', 'OP002'])).toBeUndefined();
    expect(pickContext('OP999', ['OP001'])).toBe('OP001');
  });

  it('falls back to the only candidate, and to nothing when there are several', () => {
    expect(pickContext(undefined, ['OP001'])).toBe('OP001');
    expect(pickContext(undefined, ['OP001', 'OP002'])).toBeUndefined();
    expect(pickContext(undefined, [])).toBeUndefined();
  });
});
