import { describe, expect, it } from 'vitest';

import { parseHtml } from '../html/dom.js';
import { idsStartingWith, isTicked, parseAmount, parseCmsDate, rowValue } from './oa-fields.js';

const PAGE = parseHtml(`
  <table><tr id="mtiObjective__xc_"><td>Objective</td><td></td><td><pre>First paragraph.
- a bullet</pre></td></tr></table>
  <table id="ProfileMaximum__xc_"><tr><td><img src="radiors.gif" title="Read only Checkbox Checked"></td></tr></table>
  <table id="ProfileEstimated__xc_"><tr><td><img src="radiorn.gif" title="Read only Checkbox Not Checked"></td></tr></table>
  <table id="lead:0__xc_"><tr><td><img aria-checked="false" title="Read only Checkbox Not Checked"></td></tr></table>
  <span id="deliverable_0__11">Inception report</span><span id="deliverable_1__12">Final report</span>
  <table id="deliverable_0__11__xc_"></table>
`);

describe('OA Framework field readers', () => {
  it('reads a labelled row’s value cell with its line breaks', () => {
    expect(rowValue(PAGE, 'mtiObjective__xc_')).toBe('First paragraph.\n- a bullet');
    expect(rowValue(PAGE, 'missing__xc_')).toBe('');
  });

  it('reads a read-only radio or checkbox from its image, and knows an absent one', () => {
    expect(isTicked(PAGE, 'ProfileMaximum')).toBe(true);
    expect(isTicked(PAGE, 'ProfileEstimated')).toBe(false);
    expect(isTicked(PAGE, 'lead:0')).toBe(false);
    expect(isTicked(PAGE, 'AllowNonAdbMemberY')).toBeNull();
  });

  it('finds per-record elements by prefix, without their layout containers', () => {
    expect(idsStartingWith(PAGE, 'deliverable_').map((node) => PAGE.$(node).text())).toEqual([
      'Inception report',
      'Final report',
    ]);
  });

  it('reads amounts and CMS dates as printed', () => {
    expect(parseAmount('USD 130,000')).toBe(130_000);
    expect(parseAmount('0.95')).toBe(0.95);
    expect(parseAmount('TBD')).toBeNull();
    expect(parseCmsDate('13-Jan-2027 04:00 PM Manila local time')).toBe('2027-01-13');
    expect(parseCmsDate('not stated')).toBeNull();
  });
});
