import { describe, expect, it } from 'vitest';

import { initialsOf } from './record-initials';

describe('initialsOf', () => {
  it('takes the first letters of the first two words', () => {
    expect(initialsOf('Dilnoza Rahimova')).toBe('DR');
    expect(initialsOf('hydro engineering group')).toBe('HE');
  });

  it('skips legal forms and quotes, wherever they stand', () => {
    expect(initialsOf('LLC "Temir Yo‘l Qurilish"')).toBe('TY');
    expect(initialsOf('Temir Yollari JSC')).toBe('TY');
    expect(initialsOf('Joint Stock Company Uzbekistan Airways')).toBe('UA');
    expect(initialsOf('ООО «Строй Инвест»')).toBe('СИ');
    expect(initialsOf('L.L.C. Aral Water')).toBe('AW');
  });

  it('never returns an empty mark', () => {
    expect(initialsOf('LLC')).toBe('L');
    expect(initialsOf('   ')).toBe('?');
  });
});
