import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { UpstreamHttpError, UpstreamParseError } from '../errors.js';
import { parseHtml } from '../html/dom.js';
import type { CapturedFile, CapturedFileStore } from '../types.js';
import { type CmsPostbacks, readCsrn } from './csrn-reader.js';
import { parseListingRows } from './listing-parser.js';
import type { AdbPageState } from './session.js';
import type { FormEvent } from './tokens.js';

const fixture = (name: string): string =>
  readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), 'utf8');
const state = (name: string): AdbPageState => ({
  url: 'https://selfservice.adb.org/OA_HTML/OA.jsp?page=/adb/CsrnProfilePG',
  document: parseHtml(fixture(name)),
});
const LISTING = state('listing.html');
const [ROW] = parseListingRows(LISTING.document).rows;
const RFP_TABS: Readonly<Record<string, string>> = {
  lnk_tor: 'rfp-tor.html',
  lnk_cost: 'rfp-cost.html',
  lnk_datasheet: 'rfp-datasheet.html',
  lnk_evalcriteria: 'rfp-evaluation.html',
  lnk_attachments: 'rfp-attachments.html',
};
const ICS_TABS: Readonly<Record<string, string>> = {
  lnk_tor: 'ics-tor.html',
  lnk_cost: 'ics-cost.html',
};

/** The CMS as the reader sees it: each tab event answers that tab's page, each download a file. */
function fakeSession(
  options: {
    profile?: string;
    tabs?: Readonly<Record<string, string>>;
    failDownload?: string;
  } = {},
) {
  const tabs: string[] = [];
  const downloads: string[] = [];
  const session: CmsPostbacks = {
    post(_state, event: FormEvent) {
      if (event.event === 'view_csrn') {
        return Promise.resolve(state(options.profile ?? 'rfp-profile.html'));
      }
      const tab = /(lnk_[a-z]+)_tab_select/u.exec(event._FORM_SUBMIT_BUTTON ?? '')?.[1] ?? '';
      tabs.push(tab);
      return Promise.resolve(state((options.tabs ?? RFP_TABS)[tab] ?? 'not-a-profile.html'));
    },
    download(_state, event: FormEvent) {
      const source = event.source ?? '';
      downloads.push(source);
      if (options.failDownload !== undefined && source.includes(options.failDownload)) {
        return Promise.reject(new UpstreamHttpError('adb', 'https://x/', 503));
      }
      return Promise.resolve({
        url: 'https://selfservice.adb.org/OA_HTML/OADownload.jsp',
        status: 200,
        contentType: 'application/pdf',
        filename: 'file.pdf',
        bytes: new Uint8Array([37, 80, 68, 70]),
      });
    },
  };
  return { session, tabs, downloads };
}

function memoryStore(held: Record<string, string | null> = {}) {
  const saved: CapturedFile[] = [];
  const store: CapturedFileStore = {
    save(file) {
      saved.push(file);
      return Promise.resolve();
    },
    versions: () => Promise.resolve(new Map(Object.entries(held))),
  };
  return { store, saved };
}

function row() {
  if (ROW === undefined) {
    throw new Error('fixture has no rows');
  }
  return ROW;
}

describe('readCsrn', () => {
  it('walks every tab a request for proposals offers, in order, and reads each', async () => {
    const { session, tabs } = fakeSession();
    const { record, files } = await readCsrn(session, LISTING, row(), {
      noticeId: 'ADB-CSRN-119470',
      files: null,
    });

    expect(tabs).toEqual(Object.keys(RFP_TABS));
    expect(record.profile.consultantType).toBe('Firm');
    expect(record.tor?.positions).toHaveLength(9);
    expect(record.cost?.total).toBe('160,600');
    expect(record.dataSheet?.correspondenceName).toBe('Aanchal Garg Karanth');
    expect(record.evaluation?.rows.length).toBeGreaterThan(10);
    expect(record.attachments).toHaveLength(15);
    expect(files).toEqual({ captured: 0, unchanged: 0, failures: [] });
  });

  it('downloads each listed file once, skipping one whose stored version is current', async () => {
    const { session, downloads } = fakeSession();
    const held = { 'adb:csrn:120545:Authorization Letter.doc': '08-Apr-2026' };
    const { store, saved } = memoryStore(held);
    const { files } = await readCsrn(session, LISTING, row(), {
      noticeId: 'ADB-CSRN-120545',
      files: store,
    });

    // ToR tab 1, RFP sections 8, templates 3; the three web pages are never downloaded.
    expect(files).toEqual({ captured: 11, unchanged: 1, failures: [] });
    expect(downloads).toHaveLength(11);
    expect(saved[0]).toMatchObject({
      noticeId: 'ADB-CSRN-120545',
      attachment: { kind: 'tor', sourceKey: 'adb:csrn:120545:Detailed Terms of Reference' },
      contentType: 'application/pdf',
    });
    expect(new Set(saved.map((file) => file.attachment.kind))).toEqual(
      new Set(['tor', 'rfp_section', 'proposal_template']),
    );
  });

  it('records a file that fails to download and goes on with the rest', async () => {
    const { session } = fakeSession({ failDownload: 'attachmentBeanProposal:AkFileName:1' });
    const { store, saved } = memoryStore();
    const { files } = await readCsrn(session, LISTING, row(), {
      noticeId: 'ADB-CSRN-120545',
      files: store,
    });

    expect(files.captured).toBe(11);
    expect(files.failures).toHaveLength(1);
    expect(files.failures[0]).toMatch(/^CV Template SCQS\.docx: /u);
    expect(saved).toHaveLength(11);
  });

  it('lets a storage failure through: it is the host’s, not the source’s', async () => {
    const { session } = fakeSession();
    const store: CapturedFileStore = {
      save: () => Promise.reject(new Error('bucket unavailable')),
      versions: () => Promise.resolve(new Map()),
    };

    await expect(
      readCsrn(session, LISTING, row(), { noticeId: 'ADB-CSRN-120545', files: store }),
    ).rejects.toThrow('bucket unavailable');
  });

  it('refuses a profile read that answered with another page', async () => {
    const { session } = fakeSession({ profile: 'not-a-profile.html' });

    await expect(
      readCsrn(session, LISTING, row(), { noticeId: 'ADB-CSRN-120545', files: null }),
    ).rejects.toBeInstanceOf(UpstreamParseError);
  });

  it('reads the three tabs of an individual CSRN and the ToR on its profile', async () => {
    const { session, tabs, downloads } = fakeSession({
      profile: 'ics-profile.html',
      tabs: ICS_TABS,
    });
    const { store } = memoryStore();
    const { record } = await readCsrn(session, LISTING, row(), {
      noticeId: 'ADB-CSRN-125631',
      files: store,
    });

    expect(tabs).toEqual(['lnk_tor', 'lnk_cost']);
    expect(record.dataSheet).toBeNull();
    expect(record.tor?.expertise).toBe('Social safeguards');
    expect(downloads).toHaveLength(1);
    expect(downloads[0]).toContain('EoiAttachmentTable:AkFileName:0');
  });
});
