import { describe, expect, it } from 'vitest';

import {
  extractNoticeLinks,
  findTorEmail,
  formHoldsTor,
  mentionsTor,
  torAvailability,
} from './notice-links.js';
import { htmlToText } from './sanitize.js';

// The wording identifies a link; the URL is an opaque drive id. These cases are
// lifted from the live corpus, including the two that silently broke the first
// implementation: HTML-escaped query strings, and a notice listing several
// addresses of which only one takes TOR requests.

describe('classification', () => {
  it('reads the sentence before the link', () => {
    const links = extractNoticeLinks(
      'The detailed Terms of Reference (TOR) for the assignment can be found at the following link: ' +
        'https://docs.google.com/document/d/1Na/edit',
    );
    expect(links.map((link) => link.kind)).toEqual(['tor']);
    expect(links[0]?.url).toBe('https://docs.google.com/document/d/1Na/edit');
    expect(links[0]?.context).toContain('Terms of Reference (TOR)');
  });

  it.each([
    'Terms of Reference',
    'ToR',
    'TOR',
    'TORs',
    'termes de référence',
    'TdR',
    'términos de referencia',
  ])('recognises "%s"', (wording) => {
    expect(
      extractNoticeLinks(`Follow the link to read the ${wording}: https://x.io/a`)[0]?.kind,
    ).toBe('tor');
  });

  it('treats bidding documents as their own kind', () => {
    expect(
      extractNoticeLinks(
        'The bidding document may be downloaded from https://borrower.gov.uz/bid',
      )[0]?.kind,
    ).toBe('bidding');
    expect(
      extractNoticeLinks("Le dossier d'appel d'offres est disponible sur https://x.io/dao")[0]
        ?.kind,
    ).toBe('bidding');
  });

  it('does not promote an undescribed link', () => {
    expect(extractNoticeLinks('Visit https://minfin.gov.uz for more information.')[0]?.kind).toBe(
      'other',
    );
  });

  it('lets TOR outrank bidding when both are named', () => {
    expect(
      extractNoticeLinks('The bidding document and the Terms of Reference are at https://x.io/a')[0]
        ?.kind,
    ).toBe('tor');
  });

  it('does not read an addressee line as a TOR', () => {
    expect(extractNoticeLinks('To R. Karimov, see https://x.io/a')[0]?.kind).toBe('other');
  });

  it('does not reach back into the previous paragraph', () => {
    const text =
      'The detailed Terms of Reference are published separately. ' +
      'Consultants must submit their expressions of interest in a sealed envelope, clearly marked with ' +
      'the assignment title and delivered to the address below before the stated deadline, in ' +
      'accordance with the procedures of the Borrower. See https://borrower.gov.uz/news';
    expect(extractNoticeLinks(text)[0]?.kind).toBe('other');
  });
});

describe('ordering', () => {
  it('puts the TOR first wherever it sits in the text', () => {
    const links = extractNoticeLinks(
      'Registration form: https://x.io/form . The Terms of Reference can be found at https://x.io/tor .',
    );
    expect(links.map((link) => [link.kind, link.url])).toEqual([
      ['tor', 'https://x.io/tor'],
      ['bidding', 'https://x.io/form'],
    ]);
  });

  it('keeps the most specific reading of a repeated URL', () => {
    const links = extractNoticeLinks(
      'See https://x.io/tor below. The Terms of Reference for the assignment: https://x.io/tor',
    );
    expect(links).toHaveLength(1);
    expect(links[0]?.kind).toBe('tor');
  });
});

describe('URL cleaning', () => {
  it('decodes escaped ampersands', () => {
    const links = extractNoticeLinks(
      'Terms of Reference: https://docs.google.com/document/d/13r/edit?usp=sharing&amp;ouid=104755491&amp;rtpof=true',
    );
    expect(links[0]?.url).toBe(
      'https://docs.google.com/document/d/13r/edit?usp=sharing&ouid=104755491&rtpof=true',
    );
  });

  it('drops sentence punctuation', () => {
    expect(extractNoticeLinks('The ToR is at https://x.io/a/b.')[0]?.url).toBe('https://x.io/a/b');
    expect(extractNoticeLinks('(see the ToR at https://x.io/a).')[0]?.url).toBe('https://x.io/a');
  });

  it('keeps a balanced bracket inside the URL', () => {
    expect(extractNoticeLinks('The ToR is at https://x.io/a_(final)')[0]?.url).toBe(
      'https://x.io/a_(final)',
    );
  });

  it('ignores non-http schemes and hostless URLs', () => {
    expect(extractNoticeLinks('Write to mailto:a@b.io or ftp://x.io/f')).toEqual([]);
    expect(extractNoticeLinks('ToR: https://localhost/a')).toEqual([]);
  });

  it('repairs a link whose visible text ran onto its target', () => {
    // ADB-CSRN-125643: a PDF's hyperlink and its words, flattened into one run.
    const body =
      'to cover a larger number of DMCs https://www.pppmonitor.adb.org/https://www.pppmonitor.adb.org/www.adb.';
    expect(extractNoticeLinks(body).map((link) => link.url)).toEqual([
      'https://www.pppmonitor.adb.org/',
    ]);
    expect(extractNoticeLinks('ToR: https://x.io/https://x.io/docs/tor.pdf')[0]?.url).toBe(
      'https://x.io/docs/tor.pdf',
    );
  });

  it('keeps a URL that carries another address by design', () => {
    for (const url of [
      'https://web.archive.org/web/2020/https://borrower.test/tor.pdf',
      'https://x.io/viewer?url=https://x.io/tor.pdf',
      'https://x.io/docs/www.plan.pdf',
    ]) {
      expect(extractNoticeLinks(`ToR: ${url}`)[0]?.url).toBe(url);
    }
  });

  it('reads through a no-break space after the colon', () => {
    const links = extractNoticeLinks(
      'Terms of Reference (TOR) can be found at the following link:&nbsp;https://x.io/a',
    );
    expect(links[0]?.kind).toBe('tor');
  });

  it('finds a TOR linked as words once the HTML keeps its targets', () => {
    const html =
      '<p>The <a href="https://drive.example.com/tor">Terms of Reference</a> are attached.</p>';
    const links = extractNoticeLinks(htmlToText(html, { keepLinkTargets: true }));
    expect(links).toEqual([
      { url: 'https://drive.example.com/tor', kind: 'tor', context: 'The Terms of Reference' },
    ]);
  });
});

describe('TOR e-mail fallback', () => {
  it('returns only the address introduced by TOR wording', () => {
    const text =
      'Expressions of interest must be delivered to submissions@pmu.uz . ' +
      'The Terms of Reference may be requested by e-mail from tor@pmu.uz .';
    expect(findTorEmail(text)).toBe('tor@pmu.uz');
  });

  it('drops the sentence full stop from the address', () => {
    expect(findTorEmail('The ToR can be requested from udip@it-park.uz.')).toBe('udip@it-park.uz');
  });

  it('does not offer an unrelated address', () => {
    expect(findTorEmail('Contact the PIU at info@pmu.uz .')).toBeNull();
  });

  it('has no link text for a URL that opens the text', () => {
    expect(extractNoticeLinks('https://x.io/a is the portal')[0]?.context).toBeNull();
  });

  it('handles empty text', () => {
    expect(findTorEmail('')).toBeNull();
    expect(extractNoticeLinks('')).toEqual([]);
    expect(mentionsTor('')).toBe(false);
  });
});

describe('mentions and availability', () => {
  it('detects a TOR named without a link or an address', () => {
    expect(mentionsTor('Detailed Terms of Reference will be shared with shortlisted firms.')).toBe(
      true,
    );
  });

  it('does not fire on a word that merely contains tor', () => {
    expect(mentionsTor('Sector monitoring and contractor supervision.')).toBe(false);
  });

  it('reports the most useful way to get the TOR', () => {
    expect(torAvailability('The ToR is at https://x.io/a')).toEqual({
      state: 'link',
      links: [{ url: 'https://x.io/a', kind: 'tor', context: 'The ToR is at' }],
      email: null,
    });
    expect(torAvailability('The ToR can be requested from udip@it-park.uz.')).toEqual({
      state: 'email',
      email: 'udip@it-park.uz',
    });
    expect(torAvailability('The ToR will be shared later.')).toEqual({ state: 'mention' });
    expect(torAvailability('Nothing here.')).toEqual({ state: 'none' });
    expect(torAvailability(null)).toEqual({ state: 'none' });
  });

  it('offers both the links and an address to ask when the notice gives both', () => {
    const both = torAvailability(
      'The ToR is at https://x.io/tor and https://x.io/tor-annex. The ToR may also be requested from tor@pmu.uz.',
    );
    expect(both.state === 'link' && both.links.map((link) => link.url)).toEqual([
      'https://x.io/tor',
      'https://x.io/tor-annex',
    ]);
    expect(both.state === 'link' && both.email).toBe('tor@pmu.uz');
  });
});

describe('TOR carried by the bank form', () => {
  const terms = {
    expertise: [],
    keywords: ['Liaison'],
    objective: null,
    scope: null,
    outputs: null,
  };

  it('counts a stated objective, scope or outputs', () => {
    expect(formHoldsTor({ ...terms, scope: 'The Consultant will support the preparation.' })).toBe(
      true,
    );
    expect(formHoldsTor({ ...terms, outputs: 'Monthly progress reports.' })).toBe(true);
  });

  it('does not count keywords alone, blank text or no form', () => {
    expect(formHoldsTor(terms)).toBe(false);
    expect(formHoldsTor({ ...terms, objective: '   ' })).toBe(false);
    expect(formHoldsTor(null)).toBe(false);
  });
});
