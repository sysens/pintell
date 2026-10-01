import { load } from 'cheerio';

import { UpstreamParseError } from '../errors.js';
import { sha256Hex } from '../shared/hash.js';
import type { SourceProject, SourceProjectDocument } from '../types.js';
import { givenNameFirst } from './iati-parser.js';

const MONTHS: Readonly<Record<string, string>> = {
  Jan: '01',
  Feb: '02',
  Mar: '03',
  Apr: '04',
  May: '05',
  Jun: '06',
  Jul: '07',
  Aug: '08',
  Sep: '09',
  Oct: '10',
  Nov: '11',
  Dec: '12',
};

function clean(value: string): string {
  return value.replace(/\s+/gu, ' ').trim();
}

function date(value: string): string | null {
  const found = /^(\d{1,2}) ([A-Z][a-z]{2}) (\d{4})$/u.exec(value);
  if (found === null) return null;
  const month = MONTHS[found[2] ?? ''];
  return month === undefined ? null : `${found[3]}-${month}-${(found[1] ?? '').padStart(2, '0')}`;
}

/** Reads only fields actually printed in ADB's public Project Data Sheet. */
export function projectFromPage(projectId: string, country: string, html: string): SourceProject {
  const url = `https://www.adb.org/projects/${encodeURIComponent(projectId)}/main`;
  const $ = load(html);
  const title = clean($('title').first().text());
  if (/Just a moment|Attention Required|Cloudflare/iu.test(title)) {
    throw new UpstreamParseError('adb', 'project page', 'Cloudflare challenge', url);
  }
  const fields = new Map<string, string>();
  $('main dl.pds dt').each((_, element) => {
    const label = clean($(element).text());
    const value = clean($(element).next('dd').text());
    if (label !== '' && value !== '') fields.set(label, value);
  });
  if (fields.get('Project Number') !== projectId || !fields.has('Project Name')) {
    throw new UpstreamParseError(
      'adb',
      'project page',
      'missing or mismatched project number',
      url,
    );
  }
  const documents = new Map<string, SourceProjectDocument>();
  $('main a[href]').each((_, element) => {
    const href = $(element).attr('href') ?? '';
    if (!href.startsWith('/projects/documents/')) return;
    const documentUrl = new URL(href, 'https://www.adb.org').toString();
    const documentTitle = clean($(element).text());
    if (documentTitle === '') return;
    documents.set(documentUrl, {
      id: `adb-${sha256Hex(documentUrl).slice(0, 32)}`,
      title: documentTitle,
      type: 'Project document',
      date: null,
      language: 'en',
      url: documentUrl,
      isFile: false,
    });
  });
  const pageCountry = fields.get('Country / Economy') ?? '';
  return {
    id: projectId,
    source: 'adb',
    name: fields.get('Project Name') ?? '',
    description: fields.get('Description') ?? '',
    country: country || (pageCountry.startsWith('Regional') ? 'Regional' : pageCountry),
    status: fields.get('Project Status') ?? '',
    implementingAgency: fields.get('Executing Agencies') ?? '',
    officerName: givenNameFirst(fields.get('Responsible ADB Officer') ?? ''),
    officerEmail: '',
    sectorLabels: [],
    sectors: [],
    approvalDate: date(fields.get('Approval') ?? ''),
    closingDate: null,
    commitmentUsd: null,
    projectUrl: url,
    documents: [...documents.values()],
  };
}
