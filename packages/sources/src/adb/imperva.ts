import { z } from 'zod';

/**
 * Imperva (Incapsula) sits in front of the CMS. Now and then — mid-run as
 * often as at the start — it answers a request with a ~200-byte page that only
 * loads its own script instead of the CMS page (status 200; measured
 * 2026-11-26: the sector filter of a run whose listing and country filter had
 * passed). A plain client cannot run that script, so the page is told apart
 * here rather than misread as an OA page with no form.
 *
 * Imperva also appends the same script to every real CMS page, at its very
 * end (a 114 KB listing carried it at byte 114 467), so the script alone is
 * not the sign: the check is that script and nothing else — a short page with
 * no form. Its block page names an "Incapsula incident".
 */
export function isImpervaChallenge(text: string): boolean {
  const page = text.toLowerCase();
  if (page.includes('incapsula incident')) return true;
  return page.length < 2_000 && page.includes('_incapsula_resource') && !page.includes('<form');
}

/** The cookies Imperva sets once its check has run in a browser, by name prefix. */
const IMPERVA_COOKIE = /^(visid_incap_|incap_ses_|nlbi_|reese84$)/u;

export const impervaClearanceSchema = z.object({
  userAgent: z.string().min(1).max(512),
  cookies: z
    .array(
      z.object({
        name: z.string().regex(IMPERVA_COOKIE),
        value: z.string().min(1).max(4096),
        domain: z.string().regex(/(^|\.)adb\.org$/u),
        path: z.string().startsWith('/'),
      }),
    )
    .min(1)
    .max(20),
});

/** What a browser that passed the check hands back: Imperva's cookies and its own user agent. */
export type ImpervaClearance = z.infer<typeof impervaClearanceSchema>;

/**
 * Passes Imperva's check once in a real browser. Only Imperva's cookies come
 * back: the OA Framework session stays the HTTP client's own, since a
 * browser's JSESSIONID and form state are not valid for it.
 */
export interface ImpervaUnblocker {
  clearance(signal?: AbortSignal): Promise<ImpervaClearance>;
}

/** The clearance as `Set-Cookie` headers, ready for the session's cookie jar. */
export function clearanceCookies(clearance: ImpervaClearance): string[] {
  return clearance.cookies.map(
    (cookie) => `${cookie.name}=${cookie.value}; Domain=${cookie.domain}; Path=${cookie.path}`,
  );
}
