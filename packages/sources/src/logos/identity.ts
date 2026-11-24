import type { IngestedSource } from '@pintell/contracts';

import type { Upstream } from '../errors.js';
import type { HtmlDocument } from '../html/dom.js';

/**
 * Where a bank's logo is read from. The page's own markup names the file, so a
 * redesign that moves it is followed; the fallback is the address last seen,
 * for a page that cannot be read or no longer names one.
 */
export interface LogoLocation {
  readonly pageUrl: string;
  /** The logo's address as the page names it, resolved against the page (`imageUrl`); null for none. */
  readonly find: (page: HtmlDocument, pageUrl: string) => string | null;
  readonly fallbackUrl: string;
  /**
   * The colour the bank shows this mark on, composed behind it when stored:
   * a white mark would vanish on a white tile. Null when the mark carries its
   * own colours.
   */
  readonly backdrop: string | null;
}

/** Who a source is, as its adapter declares it (docs/ARCHITECTURE.md, "Bank logos"). */
export interface BankIdentity {
  readonly source: IngestedSource;
  /** The bank's own English name, for logs and records; the UI names banks from its catalogue. */
  readonly name: string;
  readonly homepageUrl: string;
  /** The upstream its website counts against, for errors and pacing. */
  readonly upstream: Upstream;
  readonly logo: LogoLocation;
}

/**
 * The `attribute` of the first element matching `selector`, as an absolute
 * https URL. Anything else (a `data:` image, a script URL) is no logo.
 */
export function imageUrl(
  page: HtmlDocument,
  selector: string,
  attribute: string,
  pageUrl: string,
): string | null {
  const value = page.$(selector).first().attr(attribute)?.trim();
  if (value === undefined || value === '') {
    return null;
  }
  try {
    const url = new URL(value, pageUrl);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}
