import { describe, expect, it } from 'vitest';

import { fullChatHref, isChatPath, tenderOfPath } from './widget-scope';

describe('tenderOfPath', () => {
  it('scopes a tender page and every page below it to that tender', () => {
    expect(tenderOfPath('/tenders/OP00312345')).toBe('OP00312345');
    expect(tenderOfPath('/tenders/OP00312345/rural-roads-rehabilitation')).toBe('OP00312345');
    expect(tenderOfPath('/tenders/EBRD-1234/compliance')).toBe('EBRD-1234');
    expect(tenderOfPath('/tenders/ADB%3A58123-001')).toBe('ADB:58123-001');
  });

  it('asks the whole archive everywhere else', () => {
    expect(tenderOfPath('/tenders')).toBeNull();
    expect(tenderOfPath('/')).toBeNull();
    expect(tenderOfPath('/awards/OP00312345')).toBeNull();
    expect(tenderOfPath('/tenders/%E2%80%A6')).toBeNull();
  });
});

describe('isChatPath', () => {
  it('matches the chat and its threads only', () => {
    expect(isChatPath('/chat')).toBe(true);
    expect(isChatPath('/chat/0192d1c4-aaaa-7bbb-8ccc-000000000001')).toBe(true);
    expect(isChatPath('/chatter')).toBe(false);
    expect(isChatPath('/search')).toBe(false);
  });
});

describe('fullChatHref', () => {
  it('continues the widget thread, or opens the chat with the same scope', () => {
    expect(fullChatHref('conv_1', 'OP1')).toBe('/chat/conv_1');
    expect(fullChatHref(null, 'OP1')).toBe('/chat?notice=OP1');
    expect(fullChatHref(null, null)).toBe('/chat');
  });
});
