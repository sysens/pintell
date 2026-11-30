import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { adbProjectUrlColumn, noticeSourceUrl } from './source-urls.js';

const ADB_LISTING = 'https://selfservice.adb.org/OA_HTML/adb/xxcrs/jsp/Csrn.jsp';
const ADB_PROJECT = 'https://www.adb.org/projects/54045-001/main';

describe('noticeSourceUrl', () => {
  it('addresses a World Bank notice by its encoded id and ignores any stored link', () => {
    expect(noticeSourceUrl('worldbank', 'OP00312345', ADB_PROJECT)).toBe(
      'https://projects.worldbank.org/en/projects-operations/procurement-detail/OP00312345',
    );
    expect(noticeSourceUrl('worldbank', 'OP 1/2', null)).toBe(
      'https://projects.worldbank.org/en/projects-operations/procurement-detail/OP%201%2F2',
    );
  });

  it("prefers the notice's own page the feed names, and only an http(s) one", () => {
    const pdf = 'https://www.adb.org/sites/default/files/tenders/ifb-gs01.pdf';
    expect(noticeSourceUrl('adb', 'ADB-TENDER-1192221', ADB_PROJECT, pdf)).toBe(pdf);
    expect(noticeSourceUrl('worldbank', 'OP00312345', null, pdf)).toBe(pdf);
    expect(noticeSourceUrl('adb', 'ADB-TENDER-1', ADB_PROJECT, 'javascript:alert(1)')).toBe(
      ADB_PROJECT,
    );
    expect(noticeSourceUrl('adb', 'ADB-TENDER-1', ADB_PROJECT, null)).toBe(ADB_PROJECT);
  });

  it('sends an ebrd.com notice without a stored page to the ebrd.com listing, never to ECEPP', () => {
    expect(noticeSourceUrl('ebrd', 'EBRD-COM-9740-IFT-50601', null)).toBe(
      'https://www.ebrd.com/home/work-with-us/project-procurement/procurement-notices.html',
    );
  });

  it('addresses an EBRD notice by its display id, with or without the mirror prefix', () => {
    expect(noticeSourceUrl('ebrd', 'EBRD-12345', null)).toBe(
      'https://ecepp.ebrd.com/delta/viewNotice.html?displayNoticeId=12345',
    );
    expect(noticeSourceUrl('ebrd', '12345', 'https://evil.example')).toBe(
      'https://ecepp.ebrd.com/delta/viewNotice.html?displayNoticeId=12345',
    );
  });

  it('sends an ADB notice to its stored project page, trimmed', () => {
    expect(noticeSourceUrl('adb', 'ADB-CSRN-1', ADB_PROJECT)).toBe(ADB_PROJECT);
    expect(noticeSourceUrl('adb', 'ADB-CSRN-1', `  ${ADB_PROJECT}\n`)).toBe(ADB_PROJECT);
  });

  it('falls back to the CSRN listing when the ADB page is missing or unsafe', () => {
    for (const stored of [
      null,
      '',
      'javascript:alert(1)',
      'data:text/html,<script>1</script>',
      'ftp://www.adb.org/projects/1',
      '/projects/54045-001/main',
      `https://www.adb.org/${'x'.repeat(2100)}`,
    ]) {
      expect(noticeSourceUrl('adb', 'ADB-CSRN-1', stored)).toBe(ADB_LISTING);
    }
  });

  it('sends an AIIB notice to its published document, or the static register when absent', () => {
    const document = 'https://www.aiib.org/en/opportunities/business/project-procurement/doc.pdf';
    expect(noticeSourceUrl('aiib', 'AIIB-abc123', document)).toBe(document);
    expect(noticeSourceUrl('aiib', 'AIIB-abc123', null)).toBe(
      'https://www.aiib.org/en/opportunities/business/project-procurement/list.html',
    );
  });

  it('rebuilds a mirror-only notice page from the key in its id', () => {
    expect(noticeSourceUrl('ungm', 'UNGM-254321', null)).toBe(
      'https://www.ungm.org/Public/Notice/254321',
    );
    expect(noticeSourceUrl('ted', 'TED-123456-2026', 'https://evil.example')).toBe(
      'https://ted.europa.eu/en/notice/-/detail/123456-2026',
    );
    expect(noticeSourceUrl('grantsgov', 'GGOV-358412', null)).toBe(
      'https://www.grants.gov/search-results-detail/358412',
    );
    expect(noticeSourceUrl('afdb', 'AFDB-kenya-roads-gpn-01-2026', null)).toBe(
      'https://www.afdb.org/en/documents/kenya-roads-gpn-01-2026',
    );
    expect(noticeSourceUrl('ec', 'EC-HORIZON-CL5-2026-D3-01', null)).toBe(
      'https://ec.europa.eu/info/funding-tenders/opportunities/portal/screen/opportunities/topic-details/HORIZON-CL5-2026-D3-01',
    );
    // An id without the source's prefix carries no key to rebuild a page from.
    expect(noticeSourceUrl('ungm', 'OP00312345', null)).toBeNull();
    expect(noticeSourceUrl('isdb', 'ISDB-some-tender', null)).toBe(
      'https://www.isdb.org/project-procurement/tenders',
    );
    expect(noticeSourceUrl('iadb', 'IADB-12345', 'https://www.iadb.org/x')).toBeNull();
  });

  it('sends a hand-entered notice to the page the operator gave, or nowhere', () => {
    const page = 'https://www.undp.org/uzbekistan/procurement/notice-17';
    expect(noticeSourceUrl('other', 'MAN-7Q2K9D4XWE', page)).toBe(page);
    expect(noticeSourceUrl('other', 'MAN-7Q2K9D4XWE', null)).toBeNull();
    // A MAN- id is no bank's id: the World Bank template would point at nothing.
    expect(noticeSourceUrl('worldbank', 'MAN-7Q2K9D4XWE', 'javascript:alert(1)')).toBeNull();
    // A bank's own id keeps the bank's page, whoever entered it.
    expect(noticeSourceUrl('ebrd', 'EBRD-51234', page)).toBe(
      'https://ecepp.ebrd.com/delta/viewNotice.html?displayNoticeId=51234',
    );
  });
});

describe('adbProjectUrlColumn', () => {
  it('reads the typed contact web address for ADB, AIIB and hand-entered rows only', () => {
    const query = new PgDialect({ casing: 'snake_case' }).sqlToQuery(adbProjectUrlColumn());
    expect(query.sql).toBe(
      `case when "notices"."source" in ('adb', 'aiib', 'other') or "notices"."provenance" = 'manual' then "notices"."contact_web_url" end`,
    );
    expect(query.sql).not.toContain('raw_payload');
    expect(query.params).toEqual([]);
  });
});
