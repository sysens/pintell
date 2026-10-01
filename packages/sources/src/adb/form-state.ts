import { UpstreamParseError } from '../errors.js';
import { type HtmlDocument, attr } from '../html/dom.js';
import type { FormEvent } from './tokens.js';

/** A page's one form, as a browser would submit it. */
export interface FormState {
  /** Absolute action URL. */
  readonly action: string;
  /** Every successful control, in document order. */
  readonly fields: readonly (readonly [string, string])[];
}

/** Input types a browser never submits unless they are the button that was clicked. */
const NON_SUBMITTED_INPUTS = new Set(['submit', 'button', 'image', 'reset', 'file']);

/**
 * Serialises the page's form the way a browser does.
 *
 * Every hidden input goes back unchanged — not defensive copying: the form's
 * `FORM_MAC_LIST` names the fields the server verifies, and dropping one fails
 * the whole post. An unticked checkbox or radio is absent, not "on": sending
 * every box ticked ticked every refine-by filter at once, which the CMS reads
 * as no filter, and a country search returned the whole listing. A select
 * sends its selected option and a textarea its text, as a browser does (the
 * legacy client sent both blank); disabled controls and buttons send nothing.
 */
export function readFormState(page: HtmlDocument, pageUrl: string): FormState {
  const { $ } = page;
  const named = $('form#DefaultFormName').first();
  const form = named.length > 0 ? named : $('form').first();
  const actionAttribute = form.attr('action');
  if (form.length === 0 || actionAttribute === undefined || actionAttribute.trim() === '') {
    throw new UpstreamParseError('adb', 'form state', 'page carries no submittable form', pageUrl);
  }
  // OA pages carry one form. The HTML parser can leave a form's controls
  // outside the form element when the markup opens it inside a table cell,
  // while a browser still submits them through its form pointer — so with a
  // single form every control on the page belongs to it.
  const controls =
    $('form').length === 1 ? $('input, select, textarea') : form.find('input, select, textarea');
  const fields: [string, string][] = [];
  for (const control of controls.toArray()) {
    const element = $(control);
    const name = element.attr('name');
    if (name === undefined || name === '' || element.attr('disabled') !== undefined) {
      continue;
    }
    const tag = control.name.toLowerCase();
    if (tag === 'select') {
      const chosen = element.find('option[selected]').first();
      const option = chosen.length > 0 ? chosen : element.find('option').first();
      if (option.length > 0) {
        fields.push([name, option.attr('value') ?? option.text().trim()]);
      }
      continue;
    }
    if (tag === 'textarea') {
      fields.push([name, element.text()]);
      continue;
    }
    const type = (attr($, control, 'type') ?? 'text').toLowerCase();
    if (NON_SUBMITTED_INPUTS.has(type)) {
      continue;
    }
    if ((type === 'checkbox' || type === 'radio') && element.attr('checked') === undefined) {
      continue;
    }
    const fallback = type === 'checkbox' || type === 'radio' ? 'on' : '';
    fields.push([name, element.attr('value') ?? fallback]);
  }
  return { action: new URL(actionAttribute, pageUrl).href, fields };
}

/**
 * The fields to post: the page's own form with `event` layered on top.
 * `drop` removes controls safe to leave out — a filter box the page rendered
 * ticked, which the next search must not carry over. Later duplicates of a
 * name replace earlier ones in place, as the legacy dict did.
 */
export function replayForm(
  state: FormState,
  event: FormEvent,
  drop: readonly string[] = [],
): [string, string][] {
  const merged = new Map<string, string>();
  for (const [name, value] of state.fields) {
    merged.set(name, value);
  }
  for (const name of drop) {
    merged.delete(name);
  }
  for (const [name, value] of Object.entries(event)) {
    merged.set(name, value);
  }
  return [...merged.entries()];
}
