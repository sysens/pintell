import { UpstreamParseError } from '../errors.js';
import { parseHtml, textOf } from '../html/dom.js';
import { eceppUrl } from './opportunity-page.js';
import { ebrdCredentialsSchema, type EbrdCredentials } from './opportunity-types.js';

export interface EbrdLoginForm {
  readonly action: string;
  readonly fields: readonly (readonly [string, string])[];
}

/** Replay the server's current CAS execution/CSRF state without executing page scripts. */
export function ebrdLoginForm(
  html: string,
  pageUrl: string,
  credentials: EbrdCredentials | undefined,
): EbrdLoginForm | null {
  const { $ } = parseHtml(html);
  const forms = $('form').filter((_, form) => $(form).find('input[type="password"]').length > 0);
  if (forms.length === 0) return null;
  const validated = ebrdCredentialsSchema.safeParse(credentials);
  if (!validated.success)
    throw new UpstreamParseError('ebrd', 'login', 'EBRD_EMAIL and EBRD_PASSWORD are required');
  if (forms.length !== 1) throw new UpstreamParseError('ebrd', 'login', 'ambiguous login form');
  const form = forms.first();
  if ((form.attr('method') ?? 'get').toLowerCase() !== 'post')
    throw new UpstreamParseError('ebrd', 'login', 'login form must use POST');
  const action = eceppUrl(form.attr('action') ?? pageUrl, pageUrl);
  const service = new URL(action).searchParams.get('service');
  if (service !== null) eceppUrl(service, pageUrl);
  const passwords = form.find('input[type="password"]');
  const users = form.find(
    'input[type="email"],input[autocomplete="username"],input[name="username" i],input[name="email" i],input[name="j_username"]',
  );
  const username = users.length === 1 ? users : form.find('input[type="text"]');
  const emailName = username.attr('name');
  const passwordName = passwords.attr('name');
  if (passwords.length !== 1 || username.length !== 1 || !emailName || !passwordName)
    throw new UpstreamParseError('ebrd', 'login', 'ambiguous credential inputs');
  const fields: [string, string][] = [];
  for (const input of form.find('input').toArray()) {
    const element = $(input);
    const name = element.attr('name');
    const type = (element.attr('type') ?? 'text').toLowerCase();
    if (
      !name ||
      element.attr('disabled') !== undefined ||
      ['file', 'button', 'reset', 'image'].includes(type)
    )
      continue;
    if (['checkbox', 'radio'].includes(type) && element.attr('checked') === undefined) continue;
    let value =
      name === emailName
        ? validated.data.email
        : name === passwordName
          ? validated.data.password
          : (element.attr('value') ?? '');
    if (name === 'service' && value !== '') value = eceppUrl(value, pageUrl);
    fields.push([name, value]);
  }
  const buttons = form.find('button[type="submit"],button:not([type])').toArray();
  if (buttons.length > 1 || form.find('input[type="submit"]').length > 1)
    throw new UpstreamParseError('ebrd', 'login', 'ambiguous submit controls');
  const button = buttons[0];
  if (button !== undefined && $(button).attr('name'))
    fields.push([$(button).attr('name') ?? '', $(button).attr('value') ?? '']);
  return { action, fields };
}

export function hasLoginForm(html: string): boolean {
  const { $ } = parseHtml(html);
  return $('form input[type="password"]').length > 0;
}

/**
 * The CAS MFA form as a POST: `token` submits the six-digit code, `null` asks
 * the server to email a fresh one (`_eventId=resend`). The page's current
 * `execution` state is replayed unchanged, as for the password form.
 */
export function ebrdMfaForm(html: string, pageUrl: string, token: string | null): EbrdLoginForm {
  const { $ } = parseHtml(html);
  const forms = $('form').filter((_, form) => $(form).find('input[name="token"]').length > 0);
  if (forms.length !== 1) throw new UpstreamParseError('ebrd', 'login', 'ambiguous MFA form');
  const form = forms.first();
  if ((form.attr('method') ?? 'get').toLowerCase() !== 'post')
    throw new UpstreamParseError('ebrd', 'login', 'MFA form must use POST');
  const action = eceppUrl(form.attr('action') ?? pageUrl, pageUrl);
  const fields: [string, string][] = [];
  for (const input of form.find('input').toArray()) {
    const element = $(input);
    const name = element.attr('name');
    const type = (element.attr('type') ?? 'text').toLowerCase();
    if (!name || ['submit', 'button', 'reset', 'image'].includes(type)) continue;
    let value = element.attr('value') ?? '';
    if (name === 'token') value = token ?? '';
    if (name === '_eventId') value = token === null ? 'resend' : 'submit';
    fields.push([name, value]);
  }
  const button = form.find(
    token === null ? 'input[type="submit"][name="resend"]' : 'input[type="submit"][name="submit"]',
  );
  if (button.length !== 1)
    throw new UpstreamParseError('ebrd', 'login', 'MFA form lacks its submit control');
  fields.push([button.attr('name') ?? '', button.attr('value') ?? '']);
  return { action, fields };
}

/** The CAS MFA page has a six-digit token input but no password field. */
export function hasMfaForm(html: string): boolean {
  const { $ } = parseHtml(html);
  return $('form input[name="token"]').length > 0 && $('form input[type="password"]').length === 0;
}

export function portalLoginUrl(html: string, pageUrl: string): string | null {
  const { $ } = parseHtml(html);
  const links = $('a[href]')
    .toArray()
    .filter((link) => /^(log\s*in|sign\s*in)(\s*\/\s*register)?$/iu.test(textOf(link).trim()));
  if (links.length === 0) return null;
  if (links.length !== 1 || links[0] === undefined)
    throw new UpstreamParseError('ebrd', 'login', 'ambiguous login destination');
  return eceppUrl($(links[0]).attr('href') ?? '', pageUrl);
}

/** Recognize only literal navigation; arbitrary JavaScript is never evaluated. */
export function portalRedirect(html: string, pageUrl: string): string | null {
  const { $ } = parseHtml(html);
  const destinations = new Set<string>();
  for (const meta of $('meta[http-equiv]').toArray()) {
    if (($(meta).attr('http-equiv') ?? '').toLowerCase() !== 'refresh') continue;
    const href = /^\s*\d+\s*;\s*url\s*=\s*["']?([^"']+?)["']?\s*$/iu.exec(
      $(meta).attr('content') ?? '',
    )?.[1];
    if (href) destinations.add(eceppUrl(href, pageUrl));
  }
  for (const script of $('script:not([src])').toArray()) {
    const source = $(script).text();
    const match = /^\s*(?:window\.)?location(?:\.href)?\s*=\s*(["'])([^"'\r\n]+)\1\s*;?\s*$/u.exec(
      source,
    );
    if (match?.[2]) destinations.add(eceppUrl(match[2], pageUrl));
  }
  if (destinations.size > 1)
    throw new UpstreamParseError('ebrd', 'navigation', 'ambiguous script redirects');
  return [...destinations][0] ?? null;
}
