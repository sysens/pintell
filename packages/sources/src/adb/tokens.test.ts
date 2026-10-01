import { describe, expect, it } from 'vitest';

import {
  csrnIdFromRowId,
  parseLauncherTokens,
  parseNavBarSubmit,
  parseUixEvent,
  viewCsrnEvent,
} from './tokens.js';

describe('csrnIdFromRowId', () => {
  it('strips the eight-character MAC by length', () => {
    // A MAC starting with a digit is what a greedy digit match gets wrong: it
    // would read "1238351" and mint a second row for this notice.
    expect(csrnIdFromRowId('CsrnHomeAM.CsrnResultVO11238351Tr5Zieg')).toBe('123835');
    expect(csrnIdFromRowId('CsrnHomeAM.CsrnResultVO1120545OeK74Aag')).toBe('120545');
  });

  it('refuses anything that does not leave a plain integer', () => {
    for (const rowId of [
      '',
      'CsrnHomeAM.SomeOtherVO1120545OeK74Aag',
      'CsrnHomeAM.CsrnResultVO1short',
      'CsrnHomeAM.CsrnResultVO1abcdefOeK74Aag',
    ]) {
      expect(csrnIdFromRowId(rowId)).toBeNull();
    }
  });
});

describe('parseNavBarSubmit', () => {
  const quoted =
    "_navBarSubmit('DefaultFormName', 'goto','atResults',1,'26jWlMBqlN', '25hPmHNcoe','atResults');return false";

  it('reads the signed value off the link instead of computing an offset', () => {
    expect(parseNavBarSubmit(quoted)).toEqual({
      event: 'goto',
      source: 'atResults',
      value: '26jWlMBqlN',
      size: '25hPmHNcoe',
      partialTargets: 'atResults',
    });
  });

  it('still paginates when a fresh session renders the target as bare null', () => {
    // Requiring quotes here is what made the first live run stop after one page.
    const fresh = quoted.replace("'25hPmHNcoe','atResults'", "'25hPmHNcoe',null");
    const event = parseNavBarSubmit(fresh);
    expect(event?.value).toBe('26jWlMBqlN');
    expect(event).not.toHaveProperty('partialTargets');
  });

  it('reads handlers whose quotes arrive double-encoded', () => {
    expect(parseNavBarSubmit(quoted.replaceAll("'", '&#39;'))?.value).toBe('26jWlMBqlN');
  });

  it('is null for anything else', () => {
    expect(parseNavBarSubmit('return false')).toBeNull();
  });
});

describe('parseUixEvent / launcher tokens', () => {
  it('reads a filter option’s own signed postback', () => {
    const handler =
      "_uixspu('DefaultFormName',1,'SearchAdvance','mcbChkCountry',0,0,{'_FORM_SUBMIT_BUTTON':'_fwk_b','evtSrcRowIdx':'40k1','evtSrcRowId':'CsrnHomeAM.CsrnCountryVO11'});return false;";
    expect(parseUixEvent(handler)).toEqual({
      event: 'SearchAdvance',
      source: 'mcbChkCountry',
      _FORM_SUBMIT_BUTTON: '_fwk_b',
      evtSrcRowIdx: '40k1',
      evtSrcRowId: 'CsrnHomeAM.CsrnCountryVO11',
    });
  });

  it('turns a row launcher into the view_csrn postback', () => {
    const tokens = parseLauncherTokens(
      "submitForm('DefaultFormName',1,{'evtSrcRowIdx':'0ZijZjI_x','CsrnId':'{!!token0','evtSrcRowId':'CsrnHomeAM.CsrnResultVO1120545OeK74Aag','serverValidate':'0BiGJy55D',event:'view_csrn',source:'imgCsrn'});",
    );
    expect(viewCsrnEvent(tokens)).toEqual({
      event: 'view_csrn',
      source: 'imgCsrn',
      CsrnId: '{!!token0',
      evtSrcRowIdx: '0ZijZjI_x',
      evtSrcRowId: 'CsrnHomeAM.CsrnResultVO1120545OeK74Aag',
      serverValidate: '1',
    });
  });
});
