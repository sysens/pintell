import { type HtmlDocument, attr, textOf } from '../html/dom.js';
import { escapeRegExp } from '../shared/text.js';
import { type FormEvent, parseUixEvent } from './tokens.js';

/**
 * One refine-by filter of the CSRN listing: the collapsed region that must be
 * shown before its boxes render, and the name its boxes and labels share
 * (`mcbChkCountry_40__8` is labelled by `rlCountry_40__8`).
 */
export interface Facet {
  readonly region: string;
  readonly box: string;
  /** For error messages: "country filter". */
  readonly name: string;
}

export const COUNTRY_FACET: Facet = { region: 'hsCountry', box: 'Country', name: 'country filter' };
export const SECTOR_FACET: Facet = { region: 'hsSector', box: 'Sector', name: 'sector filter' };

/** One tickable value of a filter, as the listing renders it. */
export interface FacetOption {
  readonly label: string;
  /** The count the label shows. It lags the results — "Regional (73)" returned 76. */
  readonly count: number;
  /** The checkbox's form name. */
  readonly checkbox: string;
  /** The signed postback of this option's own "Go"; valid only against the page it was read from. */
  readonly event: FormEvent;
}

const FACET_LABEL = /^(?:Go\s+)?(?<label>.*?)\s*\((?<count>\d+)\)$/u;

/**
 * The options of one filter. A box and its label share a suffix, and the
 * label cell also holds the option's "Go", which is where its signed postback
 * is read.
 */
export function parseFacet(page: HtmlDocument, facet: Facet): FacetOption[] {
  const { $ } = page;
  const boxPrefix = `mcbChk${facet.box}_`;
  const options: FacetOption[] = [];
  for (const box of $(`input[type="checkbox"][id^="${boxPrefix}"]`).toArray()) {
    const name = attr($, box, 'name');
    const suffix = (attr($, box, 'id') ?? '').slice('mcbChk'.length);
    if (name === undefined || name === '' || suffix === '') {
      continue;
    }
    const labelPattern = new RegExp(`^(?!mcbChk)[A-Za-z]*${escapeRegExp(suffix)}$`, 'u');
    const labelId = page.ids.find((id) => labelPattern.test(id));
    const labelCell = labelId === undefined ? undefined : page.byId(labelId);
    if (labelCell === undefined) {
      continue;
    }
    const found = FACET_LABEL.exec(textOf(labelCell));
    const go = $(labelCell).find('button[onclick], a[onclick]').first();
    const event = parseUixEvent(go.attr('onclick') ?? '');
    const label = found?.groups?.label;
    const count = found?.groups?.count;
    if (label === undefined || count === undefined || event === null) {
      continue;
    }
    options.push({ label, count: Number(count), checkbox: name, event });
  }
  return options;
}
