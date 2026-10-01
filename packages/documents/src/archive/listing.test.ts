import { describe, expect, it } from 'vitest';

import { parseListing } from './listing.js';

describe('parseListing', () => {
  it('reads entries from 7-Zip technical listing blocks, skipping the archive block', () => {
    const lines = [
      'Path = /archive',
      'Type = Rar5',
      'Physical Size = 1234',
      '',
      'Path = Section VI',
      'Folder = +',
      'Size = 0',
      '',
      'Path = Section VI\\Spec = final.pdf',
      'Folder = -',
      'Size = 2048',
      'Encrypted = -',
      '',
      'Path = Drawings/D-01.pdf',
      'Size = 99',
      'Attributes = A -rw-rw-rw-',
      'Encrypted = +',
    ];
    expect(parseListing(lines)).toEqual([
      { path: 'Section VI', size: 0, folder: true, encrypted: false },
      { path: 'Section VI/Spec = final.pdf', size: 2048, folder: false, encrypted: false },
      { path: 'Drawings/D-01.pdf', size: 99, folder: false, encrypted: true },
    ]);
  });

  it('marks a 7z folder by its attributes and reads a missing size as zero', () => {
    expect(parseListing(['Path = Annexes', 'Attributes = D drwxrwxrwx', 'Size = '])).toEqual([
      { path: 'Annexes', size: 0, folder: true, encrypted: false },
    ]);
  });
});
