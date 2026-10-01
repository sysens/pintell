import { describe, expect, it } from 'vitest';

import { chooseNoticeId, manualNoticeId } from './manual-notice-id.js';

describe('chooseNoticeId', () => {
  it('gives each synced bank’s number the id that bank’s sync writes', () => {
    expect(chooseNoticeId('worldbank', 'OP00459233')).toEqual({
      ok: true,
      id: 'OP00459233',
      bank: true,
    });
    expect(chooseNoticeId('adb', '120545')).toEqual({
      ok: true,
      id: 'ADB-CSRN-120545',
      bank: true,
    });
    expect(chooseNoticeId('ebrd', 'EBRD-51234')).toEqual({
      ok: true,
      id: 'EBRD-51234',
      bank: true,
    });
  });

  it('refuses a number the bank does not use, or one for a funder we do not sync', () => {
    expect(chooseNoticeId('adb', 'CSRN one')).toEqual({ ok: false });
    expect(chooseNoticeId('other', '120545')).toEqual({ ok: false });
  });

  it('gives a notice without a bank number a fresh MAN- id', () => {
    expect(chooseNoticeId('worldbank', null, () => 'MAN-FIXED')).toEqual({
      ok: true,
      id: 'MAN-FIXED',
      bank: false,
    });
  });
});

describe('manualNoticeId', () => {
  it('spells ten Crockford base32 characters after the prefix', () => {
    expect(manualNoticeId(new Uint8Array([0, 1, 31, 32, 33, 255, 18, 19, 20, 21]))).toBe(
      'MAN-01Z01ZJKMN',
    );
    expect(manualNoticeId()).toMatch(/^MAN-[0-9A-HJKMNP-TV-Z]{10}$/);
  });
});
