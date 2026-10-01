import { describe, expect, it } from 'vitest';

import { torInfo } from './tender-contacts.mapper.js';

const LINKED =
  'The detailed Terms of Reference (TOR) for the assignment can be found at the following link: ' +
  'https://docs.google.com/document/d/1AbCdEfGhIjKlMnOp';
const MENTIONED = 'ToR keywords: Project Coordination, Policy Dialogue, Liaison';
const SILENT = 'Expressions of interest must be delivered by 1 October 2026.';

describe('torInfo', () => {
  it('points to the bank form when it carries the ToR and no link is published', () => {
    expect(torInfo(MENTIONED, true)).toEqual({ state: 'form' });
    expect(torInfo(SILENT, true)).toEqual({ state: 'form' });
  });

  it('keeps a published link first, and reads the text alone without a form', () => {
    expect(torInfo(LINKED, true)).toMatchObject({ state: 'link' });
    expect(torInfo(MENTIONED, false)).toEqual({ state: 'mention' });
    expect(torInfo(SILENT, false)).toEqual({ state: 'none' });
  });
});
