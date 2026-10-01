import { decodeEntities } from '../html/dom.js';

/** Form fields posted on top of a replayed page to trigger one OA Framework event. */
export type FormEvent = Readonly<Record<string, string>>;

/**
 * OA Framework signs a row or page token by appending a fixed-width MAC.
 * Every token observed carries exactly eight trailing characters.
 */
const MAC_LENGTH = 8;

/** `CsrnHomeAM.CsrnResultVO1` + row key + MAC. The `1` names the view-object instance, not the key. */
const ROW_ID_PREFIX = 'CsrnResultVO1';

/**
 * The CSRN's own key out of `CsrnHomeAM.CsrnResultVO1<key><mac>`.
 *
 * The MAC is stripped by length, never by reading digits greedily, and the
 * difference is not academic: the MAC often starts with a digit, which a greedy
 * read appends to the key. Measured over one 25-row page fetched twice, 6 of
 * 25 rows changed identity between the two visits under a greedy read; the
 * fixed eight characters gave the same id every time.
 *
 * A wrong key does not fail loudly — it writes a second primary key for a
 * notice already mirrored. So anything that does not leave a plain integer
 * behind returns null, and the row is dropped rather than guessed at.
 */
export function csrnIdFromRowId(rowId: string): string | null {
  const at = rowId.indexOf(ROW_ID_PREFIX);
  if (at === -1) {
    return null;
  }
  const tail = rowId.slice(at + ROW_ID_PREFIX.length);
  if (tail.length <= MAC_LENGTH) {
    return null;
  }
  const key = tail.slice(0, -MAC_LENGTH);
  return /^\d+$/u.test(key) ? key : null;
}

/**
 * `_navBarSubmit('DefaultFormName','goto','atResults',1,'<value>','<size>',<targets>)`.
 *
 * The last argument is the partial-refresh target and it is not always a
 * string: a fresh guest session renders bare `null`, the same page reached by a
 * postback renders `'atResults'`. Requiring quotes there is what made the first
 * live run stop after one page.
 */
const NAV_BAR_SUBMIT =
  /_navBarSubmit\(\s*'([^']*)'\s*,\s*'([^']*)'\s*,\s*'([^']*)'\s*,\s*(\d+)\s*,\s*'([^']*)'\s*,\s*'([^']*)'\s*,\s*(?:'([^']*)'|null)\s*\)/u;

/**
 * The postback behind a "Next 25" link, read verbatim off its handler. Value
 * and size are MAC-signed, so a computed offset is rejected — this is why the
 * walk is strictly sequential.
 */
export function parseNavBarSubmit(onclick: string): FormEvent | null {
  const found = NAV_BAR_SUBMIT.exec(decodeEntities(onclick));
  if (found === null) {
    return null;
  }
  const [, , event = '', source = '', , value = '', size = '', targets] = found;
  const params: Record<string, string> = { event, source, value, size };
  // Only when the page asked for a partial refresh. An empty `partialTargets`
  // is not the same as none: it asks OA Framework to re-render nothing, and
  // the reply carries no results table.
  if (targets !== undefined && targets !== '') {
    params.partialTargets = targets;
  }
  return params;
}

/** `_uixspu('DefaultFormName',1,'SearchAdvance','mcbChkCountry',0,0,{…})`: a filter's own "Go". */
const UIX_EVENT = /_uixspu\('[^']*',\d+,'([^']*)','([^']*)',\d+,\d+,\{(.*?)\}\)/u;
const QUOTED_PAIR = /'([^']+)':'([^']*)'/gu;

/** The event, its source and the signed parameters a `_uixspu` handler posts. */
export function parseUixEvent(onclick: string): FormEvent | null {
  const found = UIX_EVENT.exec(decodeEntities(onclick));
  if (found === null) {
    return null;
  }
  const [, event = '', source = '', body = ''] = found;
  const params: Record<string, string> = { event, source };
  for (const [, name = '', value = ''] of body.matchAll(QUOTED_PAIR)) {
    params[name] = value;
  }
  return params;
}

/** The three signed arguments the per-row "View CSRN" launcher carries. */
export interface LauncherTokens {
  readonly csrnId: string;
  readonly rowIndex: string;
  readonly rowId: string;
}

export function parseLauncherTokens(onclick: string): LauncherTokens {
  const text = decodeEntities(onclick);
  const read = (name: string): string =>
    new RegExp(`'${name}'\\s*:\\s*'([^']*)'`, 'u').exec(text)?.[1] ?? '';
  return { csrnId: read('CsrnId'), rowIndex: read('evtSrcRowIdx'), rowId: read('evtSrcRowId') };
}

/** The postback that opens one row's profile page, against the page state the row came from. */
export function viewCsrnEvent(tokens: LauncherTokens): FormEvent {
  return {
    event: 'view_csrn',
    source: 'imgCsrn',
    CsrnId: tokens.csrnId,
    evtSrcRowIdx: tokens.rowIndex,
    evtSrcRowId: tokens.rowId,
    serverValidate: '1',
  };
}

/** `submitForm('DefaultFormName',0,{…})`: the whole parameter object a link posts. */
const SUBMIT_FORM = /submitForm\('[^']*',\d+,\{(.*)\}\)/su;
/** `'name':'value'` or `name:'value'` — the CMS quotes some keys and not others. */
const FORM_PARAM = /'?([A-Za-z_]\w*)'?\s*:\s*'([^']*)'/gu;

/**
 * Every parameter a `submitForm` handler posts, read verbatim. An attachment
 * link downloads through one: its document ids are encrypted per session
 * (`{!!…}`), so the post is only valid against the page it was read from.
 */
export function parseSubmitForm(onclick: string): FormEvent | null {
  const body = SUBMIT_FORM.exec(decodeEntities(onclick))?.[1];
  if (body === undefined) {
    return null;
  }
  const params: Record<string, string> = {};
  for (const [, name = '', value = ''] of body.matchAll(FORM_PARAM)) {
    params[name] = value;
  }
  return params.event === undefined ? null : params;
}
