import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { parseHtml } from '../html/dom.js';
import { attachmentKind, parseAttachments, toSourceAttachment } from './attachments-parser.js';
import { parseSubmitForm } from './tokens.js';

const page = (name: string) =>
  parseHtml(readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), 'utf8'));

describe('parseAttachments', () => {
  const links = parseAttachments(page('rfp-attachments.html'));
  const byTitle = (title: string) => links.find((link) => link.attachment.title === title);

  it('reads every table of the Attachments tab, without the template link', () => {
    expect(links.map((link) => link.attachment.table)).not.toContain('');
    expect(links.map((link) => attachmentKind(link.attachment))).toEqual([
      ...Array<string>(8).fill('rfp_section'),
      'reference_link',
      'reference_link',
      'reference_link',
      'proposal_template',
      'proposal_template',
      'proposal_template',
    ]);
  });

  it('keeps a file’s name, description, version and its signed download post', () => {
    const section = byTitle(
      'TA-6822 RFP Section 3 - Instructions to Consultants (E-055154-002).pdf',
    );
    expect(section?.attachment).toMatchObject({
      description: 'RFP Section 3 - Instructions to Consultants',
      category: 'RFP-3',
      dataType: 'File',
      url: '',
      lastUpdated: '07-Sep-2026',
    });
    expect(section?.download).toMatchObject({ event: 'oaViewAttachment' });
    expect(section?.download?._FORMEVENT).toContain('AttachedDocumentId={!!');
  });

  it('names a web-page reference by its description and keeps its URL, never downloading it', () => {
    expect(byTitle('ADB Procurement Policy')).toMatchObject({
      attachment: {
        url: 'https://www.adb.org/documents/adb-procurement-policy',
        dataType: 'Web Page',
      },
      download: null,
    });
  });

  it('reads the ToR tab’s own table, and a ToR attached to an individual profile', () => {
    expect(
      parseAttachments(page('rfp-tor.html')).map((link) => attachmentKind(link.attachment)),
    ).toEqual(['tor']);
    const [individual] = parseAttachments(page('ics-profile.html'));
    expect(individual?.attachment.title).toBe('ToR - National Social Safeguards Specialist');
    expect(individual === undefined ? null : attachmentKind(individual.attachment)).toBe('tor');
  });
});

describe('toSourceAttachment', () => {
  const [file, , , , , , , , reference] = parseAttachments(page('rfp-attachments.html'));

  it('keys a captured file by CSRN and title, so a new session finds the same row', () => {
    expect(file === undefined ? null : toSourceAttachment('119470', file.attachment)).toMatchObject(
      {
        kind: 'rfp_section',
        url: null,
        sourceKey: 'adb:csrn:119470:Response to queries',
        version: '27-Jul-2026',
      },
    );
  });

  it('keeps a reference link a URL, with no source key', () => {
    expect(
      reference === undefined ? null : toSourceAttachment('119470', reference.attachment),
    ).toMatchObject({ kind: 'reference_link', sourceKey: null });
  });
});

describe('parseSubmitForm', () => {
  it('reads quoted and bare keys alike, the way the handler posts them', () => {
    expect(
      parseSubmitForm(
        "submitForm('DefaultFormName',0,{'_FORMEVENT':'Mode=VIEW&amp;&amp;DocumentId={!!x}',event:'oaViewAttachment',source:'a:0'});return false;",
      ),
    ).toEqual({
      _FORMEVENT: 'Mode=VIEW&&DocumentId={!!x}',
      event: 'oaViewAttachment',
      source: 'a:0',
    });
  });

  it('refuses a handler that names no event', () => {
    expect(parseSubmitForm("submitForm('DefaultFormName',0,{'a':'b'})")).toBeNull();
    expect(parseSubmitForm('return false;')).toBeNull();
  });
});
