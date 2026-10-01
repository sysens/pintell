import type { ProjectDocument } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { groupDocuments } from './project-documents';

function document(
  id: string,
  type: string | null,
  date: string | null,
  title = id,
): ProjectDocument {
  return {
    id,
    title,
    type,
    date,
    language: 'English',
    pdfUrl: null,
    textUrl: null,
    pageUrl: null,
  };
}

const ids = (documents: readonly ProjectDocument[]) => documents.map((item) => item.id);

describe('groupDocuments', () => {
  it('keeps the newest of a republished document and folds the rest into revisions', () => {
    const grouped = groupDocuments([
      document('plan-2024', 'Procurement Plan', '2024-03-01', 'Procurement Plan'),
      document('plan-2026', 'Procurement Plan', '2026-02-01', 'procurement  plan'),
      document('plan-2025', 'Procurement Plan', '2025-06-01', 'Procurement Plan'),
    ]);
    expect(ids(grouped.primary)).toEqual(['plan-2026']);
    expect(ids(grouped.revisions)).toEqual(['plan-2025', 'plan-2024']);
  });

  it('orders what a bidder reads by type, and the administrative record by date', () => {
    const grouped = groupDocuments([
      document('letter', 'Disbursement Letter', '2026-01-01'),
      document('esrs', 'Environmental and Social Review Summary', '2020-01-01'),
      document('pad', 'Project Appraisal Document; Report', '2021-01-01'),
      document('plan', 'Procurement Plan', '2019-01-01'),
      document('minutes', 'Minutes', null),
      document('audit', 'Audit Report', '2025-01-01'),
    ]);
    expect(ids(grouped.primary)).toEqual(['plan', 'pad', 'esrs']);
    expect(ids(grouped.secondary)).toEqual(['letter', 'audit', 'minutes']);
    expect(grouped.revisions).toEqual([]);
  });

  it('treats an untyped document as administrative and keeps undated ones last', () => {
    const grouped = groupDocuments([
      document('undated', 'Procurement Plan', null, 'Plan A'),
      document('dated', 'Procurement Plan', '2026-01-01', 'Plan B'),
      document('untyped', null, '2026-01-01'),
    ]);
    expect(ids(grouped.primary)).toEqual(['dated', 'undated']);
    expect(ids(grouped.secondary)).toEqual(['untyped']);
  });
});
