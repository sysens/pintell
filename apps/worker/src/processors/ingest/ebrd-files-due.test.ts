import { describe, expect, it } from 'vitest';

import { dueEbrdNotices, EBRD_FILES_RECHECK_MS, eceppDisplayId } from './ebrd-files-due.js';

const NOW = new Date('2026-12-01T14:26:00.000Z');
const ago = (ms: number): Date => new Date(NOW.getTime() - ms);
const HOUR = 3_600_000;

/** Soonest deadline first, as the store returns them. */
const OPEN = [
  { id: 'EBRD-46863246', eceppId: '46863123' },
  { id: 'EBRD-COM-9740-IFT-50601', eceppId: null },
  { id: 'EBRD-41178046', eceppId: '41177772' },
  { id: 'EBRD-44959931', eceppId: null },
];

describe('eceppDisplayId', () => {
  it('takes the ECEPP notice number, and refuses a notice of EBRD’s own website', () => {
    expect(eceppDisplayId('EBRD-41178046')).toBe('41178046');
    expect(eceppDisplayId('EBRD-COM-9740-IFT-50601')).toBeNull();
  });
});

describe('dueEbrdNotices', () => {
  it('takes notices never read first, then the longest unread past the recheck interval', () => {
    const checked = new Map([
      ['EBRD-46863246', ago(EBRD_FILES_RECHECK_MS + HOUR)],
      ['EBRD-41178046', ago(EBRD_FILES_RECHECK_MS + 5 * HOUR)],
    ]);
    const { due } = dueEbrdNotices(OPEN, checked, NOW);
    expect(due.map((notice) => notice.id)).toEqual([
      'EBRD-44959931',
      'EBRD-41178046',
      'EBRD-46863246',
    ]);
    expect(due[0]).toEqual({ id: 'EBRD-44959931', eceppId: null, displayId: '44959931' });
  });

  it('leaves a notice read within the interval alone', () => {
    const checked = new Map(OPEN.map((notice) => [notice.id, ago(HOUR)]));
    expect(dueEbrdNotices(OPEN, checked, NOW).due).toEqual([]);
  });

  it('stops at the run limit', () => {
    expect(dueEbrdNotices(OPEN, new Map(), NOW, { limit: 2 }).due.map((n) => n.id)).toEqual([
      'EBRD-46863246',
      'EBRD-41178046',
    ]);
  });

  it('reads exactly the notices asked for, and names the ones that are not open ECEPP notices', () => {
    const checked = new Map([['EBRD-41178046', NOW]]);
    const selection = dueEbrdNotices(OPEN, checked, NOW, {
      noticeIds: ['EBRD-41178046', 'EBRD-COM-9740-IFT-50601', 'EBRD-1', 'EBRD-41178046'],
    });
    expect(selection.due.map((notice) => notice.id)).toEqual(['EBRD-41178046']);
    expect(selection.unknown).toEqual(['EBRD-COM-9740-IFT-50601', 'EBRD-1']);
  });
});
